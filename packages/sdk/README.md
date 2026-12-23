# `@mapcairn/sdk`

[![npm version](https://img.shields.io/npm/v/@mapcairn/sdk)](https://www.npmjs.com/package/@mapcairn/sdk)
[![GitHub Release](https://img.shields.io/github/v/release/MapCairn/mapcairn)](https://github.com/MapCairn/mapcairn/releases)

The whole MapCairn SDK from one import: it re-exports `@mapcairn/core`, `@mapcairn/map` and `@mapcairn/theme` from its root, and the MapLibre adapter, `@mapcairn/adapter-maplibre`, at the subpath `@mapcairn/sdk/adapter-maplibre`, so an app learns one package name instead of the four it stands for. The interface is one standard custom element, `<mapcairn-map>`, that works in any framework or none: anywhere HTML and JavaScript run. It is the recommended install. The individual packages are the advanced option, for a host that wants fewer dependencies: `core` has no React or browser dependency, and `theme` installs without the interface.

**Status:** release candidate for 1.0.0, published under the `next` tag: until `1.0.0`, add `@next` to every `@mapcairn` package name in the install commands below. The public API is meant to stay as it is here; a problem found in the candidate is fixed in the next one. From `1.0.0` a `1.x` release only adds to the public API, apart from the parts marked `@beta`. The [changelog](https://github.com/MapCairn/mapcairn/blob/main/CHANGELOG.md) says what changed, and [what counts as the public API](https://docs.mapcairn.org/guides/public-api/) says what is covered.

## Install

```bash
npm install @mapcairn/sdk maplibre-gl
pnpm add @mapcairn/sdk maplibre-gl
yarn add @mapcairn/sdk maplibre-gl
```

The package has no React dependency. `maplibre-gl` (`^6.21.0`) is a required peer, because the adapter at the subpath needs it: npm and recent pnpm install it for you, and strict pnpm and Yarn ask you to list it, so the install line does. The root of the package never imports the engine, so an app that does not import the subpath has none in its page or its server bundle. The package is ESM only: it has no `main` field and no CommonJS build. A TypeScript project needs `moduleResolution` set to `node16`, `nodenext` or `bundler`; `node10` is not supported. `vitest` is an optional peer, needed only for `@mapcairn/sdk/core/contracts`. [Supported versions](https://docs.mapcairn.org/guides/supported-versions/) lists the MapLibre, browser, Node and package manager versions that are tested, and what is promised for every 1.x release.

## Usage

Import the stylesheet once, then what you need from the one package. The adapter and the browser services come from their subpaths:

```tsx
import "@mapcairn/sdk/styles.css";
import { defineMapCairnElement } from "@mapcairn/sdk";
import { createMapLibreMapAdapter } from "@mapcairn/sdk/adapter-maplibre";
import { createBrowserServices } from "@mapcairn/sdk/browser-services";
```

[Get started](https://docs.mapcairn.org/) has a whole app that draws a map, with the engine's worker file.

### A page with no build step

`@mapcairn/sdk/browser` draws a map on a plain page or a server-rendered one, with no React written and no build step. [A map on a server-rendered page](https://docs.mapcairn.org/guides/browser-route/) is the guide. The `<mapcairn-map>` element is a standard custom element, so it works in any framework or none; CI draws a plain HTML page and a plain Vite app in a browser, and builds and tests a Vite app that draws it from React 19.

Serve `browser.css`, `browser.js` and the `browser-*.js` files in `node_modules/@mapcairn/sdk/dist` from your own site, and give the map a height in CSS. The peer (`maplibre-gl`) installs but is never loaded by such a page, and its range is still checked. Give each of several maps on a page its own `label`. A tag is enough:

```html
<link rel="stylesheet" href="/mapcairn/browser.css" />
<script type="module" src="/mapcairn/browser-element.js"></script>
<mapcairn-map></mapcairn-map>
```

or one call. A Content Security Policy that allows no inline script needs the call in a file of your own:

```html
<script type="module">
  import { mountMap } from "/mapcairn/browser.js";
  mountMap(document.getElementById("map"));
</script>
```

`<mapcairn-map>` takes the attributes `latitude`, `longitude`, `zoom`, `bearing`, `basemap`, `theme`, `label`, `language`, `tools` (tool names separated by spaces), `region-id` and `main-landmark`; `basemap`, `theme`, `label`, `language` and `tools` are also properties that reflect to their attributes (`tools` reads as an array and is set from an array or the attribute's text), and the element sends `mapcairn-ready` once for each map, when its `ready` resolves. The first six change the map that is showing. A change to `label`, `language`, `tools`, `region-id` or `main-landmark` draws the map again, and so does a new value for `services`, `basemaps`, `layers` or `languages`; drawing it again keeps the view and resets what a person chose in the map, such as the basemap or the language. A new object with the same data is not a change, but keep the objects you pass the same from one render to the next where you can. The objects an attribute cannot hold are properties: `services`, `basemaps`, `layers`, `languages` and `view`, and `map` is the handle `mountMap` returns. `layersState` and `setLayerEnabled(id, enabled)` are also on the element and the handle: `layersState` is a store (`getState()` and `subscribe(listener)`) of which layers the map offers and whether each is on, and `setLayerEnabled` does what a layer's switch does. `chooseBasemap(id)` and `showMeasurement(mode, points)` are on both too: `chooseBasemap` picks a basemap as a person does in Layers, so the choice is saved and one whose provider is down is undone (`update({ basemap })` saves nothing), and `showMeasurement` opens Draw with `"distance"` or `"area"` and a list of `{ lat, lng }` as one unfinished line or outline, in place of the one an earlier call showed, and does nothing unless `tools` names `draw` (the input is checked first, so a bad mode or point is an error either way). `closeMeasurement()` is on both as well, tagged `@beta`: it closes Draw as closing it from the toolbar does, dropping a shape that was not finished (including one the person was still drawing), with nothing announced and focus moved to the Draw button only when it was inside the map, and does nothing when Draw is not the open tool or `tools` does not name `draw`. `refreshLayer(id)`, `setOverlay(id, { geometries })` and `clearOverlay(id)` are on both, tagged `@beta`: the first loads one layer that is on again (a feed or query layer asks its source for fresh data, and a tile layer has its tiles requested again), and the other two draw and remove GeoJSON lines and polygons of your own, in the map's look, outside the layers' state and the shared link. `showResult(result)` is on both too: it shows a search result as the search box does, fitting its `bounds` to at most zoom 16, or moving to its `center` at zoom 14 when it has none. `registerCommands(source)` and `openCommandPalette()` are on both as well: the first adds commands to the command palette and returns a function that removes them, and the second shows the palette, a dialog that lists the commands and finds them as a person types. `regionId` and `mainLandmark` are the properties of the two attributes: `region-id` gives the map region an id for a skip link, and `main-landmark` wraps the map in the page's `main` landmark, which it does not do by default. The properties `notes`, `privacyHref`, `about`, `creditsLink` and `engineNotice` take your own words and links as plain data (`notes` for privacy, routing and the pin lookup, an About block for Help, a link after the credits, and the notice for a map whose engine could not start or stopped, with an optional button that only sends a `mapcairn-notice-action` event, for your page to act on); each text is a message key or text as written, and each draws the map again when it changes. `brand` is a container the element makes: put a mark and a name in it with `append` or a framework's portal and the sheet draws them above its title. It is decoration, hidden from assistive technology and inert, so put nothing in it that a person should reach. Load `browser-element.js` before your page or app sets an object on the element, because an element that is not defined yet takes an object as text. The element sends `mapcairn-view-change`, `mapcairn-click`, `mapcairn-feature-click` and `mapcairn-error` events, with what happened in `detail`, `mapcairn-ready` (no `detail`) once for each map when its `ready` resolves, and `mapcairn-notice-action` when the button of your `engineNotice` is pressed. A mistake in what you gave the element, such as a tool name that is not one, comes as `mapcairn-error` and a line in the console that says what to change. The element never writes an attribute of its own: the attributes are written only by you, or by setting the properties that reflect to them (`regionId`, `mainLandmark`, `basemap`, `theme`, `label`, `language` and `tools`).

```js
const element = document.querySelector("mapcairn-map");
element.addEventListener("mapcairn-view-change", (event) => console.log(event.detail.zoom));
element.services = { search: mySearchProvider };
```

`defineMapCairnElement("my-map")` from `browser.js` registers the element under another name. The stylesheet makes any name a block once a map is drawn in it, from a rule that gives way to a rule of your own for `display`, so the name needs only a height in your CSS.

The names match `@mapcairn/map` where the concept is the same: `MapCairnOptions` (what `mountMap` takes), `MapHandleEvents` and `defineMapCairnElement`. `MapCairnProviders` is the providers a page writes as `services`, a part of `Services`.

Neither `@mapcairn/sdk` nor `@mapcairn/sdk/browser` adds `mapcairn-map` to `HTMLElementTagNameMap`, so their types can load together: declare the tag for your element type, as [Embed a map](https://docs.mapcairn.org/guides/embed-a-map/#typed-use-in-a-framework) shows, and `document.querySelector("mapcairn-map")` is typed. A framework that checks the tags of its templates needs a declaration for `<mapcairn-map>`; the SDK ships none and has no dependency on any framework, and `MapCairnMapProps` is the type those declarations share. [Embed a map](https://docs.mapcairn.org/guides/embed-a-map/#typed-use-in-a-framework) has the one for each of React, Preact, Solid, Vue, Svelte, Astro and Qwik, which CI type-checks, and says what Angular gives. This route has the built-in basemaps or your own, tile layers from definitions, drawing and measuring, settings kept in the page's memory, and the accessible interface. Search and Locate me appear when the page supplies a provider. The map needs `worker-src blob:` in a strict Content Security Policy, which Safari before 15.5 does not read (what that needs is in the policy page, and is outside the support promise); the [policy for this route](https://docs.mapcairn.org/guides/content-security-policy/#the-browser-route) lists every directive, and [`examples/browser`](https://github.com/MapCairn/mapcairn/tree/main/examples/browser) is a page that runs under it.

## Next steps

- Read [Get started](https://docs.mapcairn.org/) on the documentation site, which also has a page for each common task and the API reference.
- [Show a real map](https://docs.mapcairn.org/guides/extending/#show-a-real-map): the adapter, the engine's worker file and a basemap.
- [Theme the interface with your own colors](https://docs.mapcairn.org/guides/extending/#theme-the-sdk-with-your-own-colors), checked against WCAG 2.2 AA.
- [Translate the SDK](https://docs.mapcairn.org/guides/translate-the-sdk/) or offer a choice of languages.
- [Write a search provider](https://docs.mapcairn.org/guides/extending/#write-a-search-provider).
- [Add a routing provider](https://docs.mapcairn.org/guides/extending/#add-a-routing-provider).
- [Add a data layer](https://docs.mapcairn.org/guides/extending/#add-a-data-layer).
- Read the [Content Security Policy guide](https://docs.mapcairn.org/guides/content-security-policy/) before you deploy.
- Try the [playground](https://mapcairn.org/map), and read [`examples/embed`](https://github.com/MapCairn/mapcairn/tree/main/examples/embed), a whole app written against the packages.

## What it exports

| Entry point                        | Same as                                                          |
| ---------------------------------- | ---------------------------------------------------------------- |
| `@mapcairn/sdk`                    | every export of the three packages, from one flat list           |
| `@mapcairn/sdk/core`               | `@mapcairn/core`                                                 |
| `@mapcairn/sdk/core/contracts`     | `@mapcairn/core/contracts`                                       |
| `@mapcairn/sdk/adapter-maplibre`   | `@mapcairn/adapter-maplibre`, only at this subpath               |
| `@mapcairn/sdk/browser-services`   | `@mapcairn/map/browser-services`, only at this subpath           |
| `@mapcairn/sdk/theme`              | `@mapcairn/theme`                                                |
| `@mapcairn/sdk/styles.css`         | the three stylesheets, in order                                  |
| `@mapcairn/sdk/fonts.css`          | the opt-in IBM Plex Sans stylesheet, `@mapcairn/theme/fonts.css` |
| `@mapcairn/sdk/browser`            | `mountMap(element)`, a map for a page with no bundler            |
| `@mapcairn/sdk/browser/styles.css` | that map's stylesheet, `browser.css`                             |
| `@mapcairn/sdk/browser/element`    | registers `<mapcairn-map>` when it is imported                   |

Each entry point that stands for a package is an `export * from` it in the source, so a type from the umbrella is the same type as the package's own. The contract suites are not in the root, because they import a test runner.

No name is declared by more than one of the three packages. A new name that two of them declare fails the type check until the umbrella settles it.

## Dependencies and declaration merging

The umbrella depends on the three packages and the adapter at one exact version, and the five packages are released together. If your app also imports one of them directly, keep it at the umbrella's version, or you get two copies of it. Two copies of `core` fail an `instanceof` check against each other, and their `Fake*` classes do not mix.

A host that adds a service of its own by declaration merging augments `@mapcairn/core` directly (`declare module "@mapcairn/core"`), and lists `@mapcairn/core` as a dependency at the umbrella's version.

## License

`@mapcairn/sdk` is licensed under Apache-2.0, an open-source license that allows commercial use, and the [license text](https://github.com/MapCairn/mapcairn/blob/main/packages/sdk/LICENSE) comes with the package. If you redistribute the SDK, with or without changes, include a copy of the license and the NOTICE file, keep its copyright, patent and attribution notices, and say which files you changed. You do not have to publish the source of an app you build with it. [What the license means for your project](https://docs.mapcairn.org/guides/license/) says it in plain words and is not legal advice. The SDK packages depend only on permissively licensed packages. The [license section of the repository README](https://github.com/MapCairn/mapcairn#license) says more.

## Contributing and changes

The source and the issue tracker are in the [repository](https://github.com/MapCairn/mapcairn); file a bug in the [issue tracker](https://github.com/MapCairn/mapcairn/issues). Ask a question in [Discussions](https://github.com/MapCairn/mapcairn/discussions). Report a security problem privately, as [`SECURITY.md`](https://github.com/MapCairn/mapcairn/blob/main/.github/SECURITY.md) explains, not in an issue. Read [`CONTRIBUTING.md`](https://github.com/MapCairn/mapcairn/blob/main/.github/CONTRIBUTING.md) before you send a pull request. Changes between releases are listed in [`CHANGELOG.md`](https://github.com/MapCairn/mapcairn/blob/main/CHANGELOG.md).
