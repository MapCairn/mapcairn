# `@mapcairn/map`

[![npm version](https://img.shields.io/npm/v/@mapcairn/map)](https://www.npmjs.com/package/@mapcairn/map)
[![GitHub Release](https://img.shields.io/github/v/release/MapCairn/mapcairn)](https://github.com/MapCairn/mapcairn/releases)

The map user interface of MapCairn, behind one standard custom element that works in any framework or none: `<mapcairn-map>` draws the chrome around the map, the bottom sheet and its panels, the search, locate, draw (which also measures) and directions tools, and a page sets properties on it and listens to its events. Use it to put a finished, accessible interface around a MapLibre map without building each control yourself. The interface inside the element is private.

Most apps should install [`@mapcairn/sdk`](https://github.com/MapCairn/mapcairn/tree/main/packages/sdk) instead: one install, one import and one stylesheet for the whole SDK, which re-exports this package. Install `@mapcairn/map` on its own as the advanced option, for a host that wants fewer dependencies.

It never imports a map engine, an adapter or a browser service. Everything it needs comes from the `Services` bundle you set on the element, so the same element runs against real adapters in an app and against fakes in a test. It is built on [`@mapcairn/core`](https://github.com/MapCairn/mapcairn/tree/main/packages/core) and [`@mapcairn/theme`](https://github.com/MapCairn/mapcairn/tree/main/packages/theme).

**Status:** pre-1.0. While the version starts with `0.`, a minor release (the middle number) can contain a breaking change to the public API and a patch release (the last number) is not meant to, so a caret range takes patch releases but not the next minor release. The [changelog](https://github.com/MapCairn/mapcairn/blob/main/CHANGELOG.md) names each breaking change the release finds, and [what counts as the public API](https://docs.mapcairn.com/guides/public-api/) says what is covered.

## Install

```bash
npm install @mapcairn/map @mapcairn/core @mapcairn/theme
pnpm add @mapcairn/map @mapcairn/core @mapcairn/theme
yarn add @mapcairn/map @mapcairn/core @mapcairn/theme
```

`@mapcairn/core` and `@mapcairn/theme` are peer dependencies, listed in the install line because Yarn does not install peers; the examples below import from `core` too. The package has no React dependency.

The package is ESM only: it has no `main` field and no CommonJS build. A TypeScript project needs `moduleResolution` set to `node16`, `nodenext` or `bundler`; `node10` is not supported. That holds for every 1.x release ([supported versions](https://docs.mapcairn.com/guides/supported-versions/)).

The five MapCairn packages share one version, and this package takes `@mapcairn/core` and `@mapcairn/theme` as exact peers, so you list them yourself and keep every `@mapcairn/*` package you list at one version. If you list `@mapcairn/core` at another version, the npm install fails with `ERESOLVE`, and pnpm shares one copy and warns. With two copies, which a package manager that ignores peers can leave you with, errors from one copy fail an `instanceof` check against the other (`MapEngineError`, `LayerError`, `SearchError`), and the `Fake*` classes of the two copies do not mix. `npm ls @mapcairn/core` shows one version when all is well.

## Set up

Import the two stylesheets once, in your entry module. The first holds the design tokens and the second the styles of the interface. Both are plain CSS, so an app needs no vanilla-extract plugin.

```ts
import "@mapcairn/theme/tokens.css";
import "@mapcairn/map/styles.css";
```

The JavaScript imports no CSS, so the package imports on a server as a plain module. A few things are yours to provide:

- The element needs `display: block` and a height in CSS.
- The tokens name the IBM Plex Sans Variable font, which your app loads (for example from `@fontsource-variable/ibm-plex-sans`; [Get started](https://docs.mapcairn.com/#add-the-font-optional) shows how). Without it the type uses the system font through the fallback stack, whose metric-matched face `tokens.css` already declares.
- The map engine and its styles. The package never imports one; your app supplies a `MapAdapter` over MapLibre GL JS in the `Services` bundle. The MapLibre adapter is [`@mapcairn/adapter-maplibre`](https://github.com/MapCairn/mapcairn/tree/main/packages/adapter-maplibre), which `@mapcairn/sdk` re-exports at `@mapcairn/sdk/adapter-maplibre`.

The generated names of the CSS custom properties in `tokens.css` are private and can change in any release, so do not write your own stylesheet against them. [How the CSS ships](https://github.com/MapCairn/mapcairn/blob/main/DESIGN.md#how-the-css-ships) says what is and is not settled.

## Usage

Register the element, then set `services` on it:

```ts
import { createFakeServices } from "@mapcairn/core";
import { defineMapCairnElement, type MapCairnMapElement } from "@mapcairn/map";

defineMapCairnElement();
const map = document.createElement("mapcairn-map") as MapCairnMapElement;
map.services = createFakeServices();
map.addEventListener("mapcairn-view-change", (event) => {
  console.log(event.detail.zoom);
});
document.body.append(map);
```

`createFakeServices` draws no real map. A real one needs an adapter in `services.createMapAdapter`; [Show a real map](https://docs.mapcairn.com/guides/extending/#show-a-real-map) has the adapter, the engine's worker file and a basemap. In React, call `defineMapCairnElement()` before the first render, because React sets an object as a property only on an element that is already defined.

## The map element

`defineMapCairnElement()` registers `<mapcairn-map>`. Importing the package registers nothing, and on a server the call does nothing and answers `undefined`. The element draws nothing until its `services` property is set to the whole of `Services`. Give it `display: block` and a height in CSS, and import the two stylesheets as above.

It takes the attributes `latitude`, `longitude`, `zoom`, `bearing`, `basemap`, `theme`, `label`, `language`, `tools`, `region-id` and `main-landmark`, and the properties `services`, `messageStore`, `basemaps`, `layers`, `languages`, `regionId`, `mainLandmark` and `view`. `brand` is a node the element makes. It sends `mapcairn-view-change`, `mapcairn-click`, `mapcairn-feature-tap` and `mapcairn-error`, and `mapcairn-notice-action` when the button of your `engineNotice` is pressed, and `map` is its handle once it is drawn. `layersState` is a store of which layers the map offers and whether each is on (`getState()` and `subscribe(listener)`, the same object across redraws), and `setLayerEnabled(id, enabled)` does what a layer's switch in the sheet does; it does nothing while the element has no map drawn. `chooseBasemap(id)` picks a basemap as a person does in Layers, so the choice is saved once the map has loaded it and one whose provider is down is undone (`update({ basemap })` is the page's own choice and saves nothing), and `showMeasurement(mode, points)`, with `"distance"` or `"area"` and a list of `{ lat, lng }`, opens Draw with those points as one unfinished line or outline, in place of the one an earlier call showed (a draft of the person's own is finished if it is valid and dropped if not, with nothing spoken for it), and Draw shows their length or area, with focus moved into the toolbar; Finish keeps a valid line; the input is checked first, so a bad mode or a longitude outside -180 to 180 is an error even when `tools` does not name `draw`, and otherwise the call does nothing in that case. `showResult(result)` shows a search result as the search box does: it fits the result's `bounds` to at most zoom 16, or moves to its `centre` at zoom 14 when it has none (only `centre` and `bounds` are read). All three are on the element and the handle, and a call the map cannot use (an id it does not offer, a mode or a position that is not valid) is a `mapcairn-error` on the element and a `MountMapError` on the handle. The selected features are the `selection` store you give in `services`. `tools` names which of search, layers, directions, draw, Locate me and Settings it shows, and it shows none of them when left out. The map also warns, as often, when `layers` is given without the layers tool, or `languages`, `privacyHref`, `notes.privacy` or `about` without `"settings"`. Directions needs `services.routing` and is otherwise left out with a warning.

`registerCommands(source)` adds commands to the command palette and returns a function that removes the source, and `openPalette()` shows the palette, a dialog that lists the commands and finds them as a person types (it does nothing before the interface has drawn). The palette already lists commands for the page's tools, layers, basemaps, theme, units and map shape, and for each shape drawn with the Draw tool, and a "Search for ..." row when the page has the search tool. The `commands` tool adds a Commands button to the bar and the shortcut Command + K (macOS, iOS and iPadOS) or Ctrl + K, which open it. Both functions are on the element and the handle; the [extending guide](https://docs.mapcairn.com/guides/extending/#add-commands-to-the-command-palette) has the shape of a command.

`services` must be a complete, plain object: every required member of `Services`, each as a property of the object itself. The element copies it, so a member that comes from a class's prototype is lost. A required member that is missing draws no map and sends a `mapcairn-error` carrying a `MountMapError` that names it. What a member holds is not checked.

**One language for the page and the map.** A page that makes a message store with `createMessageStore` from `@mapcairn/core`, for its own text, tab title and page language, can give it to the element as `messageStore`. The map then reads the language from that store and makes none of its own, so the page and the map are in one language, and the Try again of a language that failed to load in the map's Settings asks the page's store, which the page's `lang` follows. The page keeps the store given its services: the map never does. Without `messageStore` the map makes its own. A value that is not a message store is a `MountMapError` that names the option, and a different store draws the map again.

**What the map reads and writes.** The view and the basemap are each settled on their own, in this order: the link `services.url` reads, then what `services.settings` saved (`lastView` and `basemapId`), then what you wrote on the element, then the default. So the `latitude`, `longitude`, `zoom`, `bearing` and `basemap` you write are where a first visit starts; a later change to any of them still moves the map that is showing or changes its basemap. As the map moves, and as the basemap or the layers change, it replaces the link through `services.url.write`, with the view, the basemap and the layers. Without the layers tool no layer is shown, and the layers a link names are left out of it. It saves `lastView` after a second of quiet, and at once when the map is destroyed, and it saves `basemapId` when a person picks a basemap that then loads. A change of basemap you make is not saved. Two maps given the same `url` and `settings` write to the same link and settings, so give each its own. When a change draws the map again, a view or a `basemap` you write in the same turn applies to the new map. For the rest it reads the link and the saved choices again, so a `url` that delays its writes, as one over the address bar may, can start the redrawn map on the view and the basemap the link last held, even over a change you made just before.

**Page structure and the brand.** `region-id` gives the map region an id, so a skip link your page drew before the map existed can point at it; the ids that link parts inside the map to each other stay the map's own. An id is unique in a page, so two maps, or a map and your page, must not share one, and an empty `region-id` is a `MountMapError`. `regionId` and `mainLandmark` are those two attributes as properties: `undefined` and `null` remove `region-id`, and only `true` sets `main-landmark`. The element writes no other attribute. `main-landmark`, when present, wraps the map in the page's `main` landmark, which it does not do by default because a page has one. Both draw the map again when they change. `brand` is a container the element makes when it is constructed and keeps for its life: put a mark and a name in it with `append`, or render into it with a framework's portal, and the side panel draws them in a row above its title, while there is something in it. The bottom sheet draws no brand row. The row is decoration: it is hidden from assistive technology and inert, so nothing in it can take focus, and what you put there should be a picture and a name, not a link or a button. The element never moves your nodes out of it, and a redraw or a `destroy()` leaves them in it.

**Your words and links.** Properties take text and links as plain data, each text a message key, which reads in the map's language, or text as written. `notes` has `privacy` (under Privacy in Settings), `routing` (under the directions buttons) and `pinLookup` (under "Look up address"), and a note you leave out keeps the neutral default. `privacyHref` adds a link to your privacy policy; with neither it nor `notes.privacy`, Settings has no Privacy part. `about` is the About block in Help (`heading`, `text`, a `link` that opens in a new tab and an optional `homeLink` in the same tab), and `creditsLink` is a link listed after the map credits. A link whose address is not accepted is a `MountMapError` that names the property, and the part that draws it leaves it out again: `about.link` takes an absolute `http` or `https` address only, and `about.homeLink`, `creditsLink` and `privacyHref` also take a path on your site (never `javascript:`, `data:` or `//other.example`). A link or block with no address or name is a `MountMapError`. The element holds the objects you set, not copies, so keep them the same and do not change them afterwards; `undefined` and `null` mean none. Your text is read in the map's language and has no `lang` of its own. `engineNotice` (`failed`, `stopped` and an optional `action`) is what the map says when its engine could not start or stopped working. The element draws no such notice unless you give one, and it never reloads anything, because what a reload would reload is your page's to decide: without `action` (or with an empty or blank one) the notice has only Dismiss, and with it a button of that name sends `mapcairn-notice-action` (`detail.notice` is `"engine"`, and other values may come, so listen with a default) and does nothing else, so a page that gives `action` must listen for the event and reload, or do what it prefers, or the button does nothing. A device with no WebGL, or a map whose interface could not load, is said in the map's place and not by this notice. Each property draws the map again when it changes, and a new object with the same data is not a change.

**One surface at a time.** The sheet, the draw and directions tools and the search box take turns. A sheet opened while you draw hides that toolbar and keeps the points or the shape, and closing it goes back to the tool. Escape anywhere in the element closes what is open, one step at a time, and focus goes back to the button that opened it. While drawing, Escape first drops the shape being drawn. A tap on a layer opens nothing and sends no `mapcairn-feature-tap` while draw or directions is open. With the layers tool, a pin can be dropped with the button there, the P key, a long press or a right-click, and cleared with Clear pin. The pin has a card with its coordinates and Clear pin, and, when the map's clipboard and search provider are real ones and not stand-ins, Copy and an address lookup. A basemap that cannot be loaded, or whose provider is down, is said in a message over the map with a Use previous basemap button, and a failed basemap is never saved or written to the link. The map keeps drawing the basemap it had, or the theme's default when it could not start. The picker shows the failed basemap until the person goes back or dismisses the message, and after a failed start that is the basemap the map was asked to start on, from the saved setting, a link or the page.

**Drawing and directions.** Shapes stay on the map when the draw tool closes, and a shape that was not finished goes. A link `services.url` reads may carry shapes, which are loaded only with the draw tool, and Copy link with shapes builds one with `services.url.link`. The Shapes button of the draw toolbar opens a sheet that holds the Shapes section alone. Directions asks `services.routing` for a route or a travel-time area only when a button is pressed, and lists the provider's `credits` while one is drawn. A change that draws the map again drops the shapes and the stops.

**An attribute wins.** A `theme` or `language` attribute is written to `services.settings` every time the element draws the map or draws it again, and when it changes. So it replaces what your settings store had saved, and what a person chose in Settings is replaced at the next redraw. Leave the attribute out to let the settings decide. Removing the `theme` or `language` attribute writes nothing: the settings keep what they hold.

**Give each thing once.** The catalogues in `services` are used as they are, and the same one cannot also be plain data. With `layers` and a catalogue in `services.layers`, `basemaps` and `services.basemaps`, or `languages` and `services.languages`, the element draws no map and sends a `mapcairn-error` carrying a `MountMapError` that says which to remove. For layers, only `emptyLayerCatalogue` itself counts as no catalogue. An empty catalogue of your own counts as given, and so does the one `createFakeServices` makes, so pass `emptyLayerCatalogue` as `services.layers` to use plain `layers`. `basemaps` and `languages` count as given whenever `services` has them.

`@mapcairn/sdk/browser` has the other definition, `defineMapElement`, which draws with defaults of its own and takes only your providers as `services`. A page uses one of the two: registering one element name through both throws a `MountMapError` that names them. The `defaults` parameter of `defineMapCairnElement`, `mountMapCairn`, `MapDefaults` and `MapServicesInput` are internal, for `@mapcairn/sdk/browser`, and are not supported outside it.

## What it exports

Everything comes from `@mapcairn/map`:

- **The map element:** `defineMapCairnElement`, `MountMapError` and the types of the element, its events, its handle, its options and its stores (`MapCairnMapElement`, `MapCairnMapEventMap`, `MapHandle`, `MapLayersState` and the others).
- **The server skeleton:** `chromeSkeletonHtml` and `chromeSkeletonCopy`. A server sends the skeleton of the controls as plain HTML so the page has its controls in their places before any script runs. The element does not remove it: the page keeps it until the element has drawn its map region, then takes it away, as the reference host does. The skeleton is the same string in the browser, so a page that hydrates it agrees with it.

The interface components, the hooks, the primitives and the `MapView` host that `0.2.0` exported are not public in later releases: a host that wants its own arrangement builds on `@mapcairn/core` and the MapLibre adapter. [Migrate from 0.2.0 to the map element](https://docs.mapcairn.com/guides/migrate-to-the-element/) says what replaced each of them. The chrome's slots, the sheet detents and the accessibility contract of each component, which stay as the element draws them, are in [`DESIGN.md`](https://github.com/MapCairn/mapcairn/blob/main/DESIGN.md). For how map fits with the other packages, read [`ARCHITECTURE.md`](https://github.com/MapCairn/mapcairn/blob/main/ARCHITECTURE.md).

## Licence

`@mapcairn/map` is licensed under Apache-2.0, an open-source licence that allows commercial use, and the [licence text](https://github.com/MapCairn/mapcairn/blob/main/packages/map/LICENSE) comes with the package. If you redistribute the SDK, with or without changes, include a copy of the licence and the NOTICE file, keep its copyright, patent and attribution notices, and say which files you changed. You do not have to publish the source of an app you build with it. [What the licence means for your project](https://docs.mapcairn.com/guides/licence/) says it in plain words and is not legal advice. The SDK packages depend only on permissively licensed packages. The [licence section of the repository README](https://github.com/MapCairn/mapcairn#licence) says more.

## Contributing and changes

The source and the issue tracker are in the [repository](https://github.com/MapCairn/mapcairn); file a bug in the [issue tracker](https://github.com/MapCairn/mapcairn/issues). Ask a question in [Discussions](https://github.com/MapCairn/mapcairn/discussions). Report a security problem privately, as [`SECURITY.md`](https://github.com/MapCairn/mapcairn/blob/main/.github/SECURITY.md) explains, not in an issue. Read [`CONTRIBUTING.md`](https://github.com/MapCairn/mapcairn/blob/main/.github/CONTRIBUTING.md) before you send a pull request. Changes between releases are listed in [`CHANGELOG.md`](https://github.com/MapCairn/mapcairn/blob/main/CHANGELOG.md).
