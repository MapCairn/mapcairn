<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-mark-dark.svg">
    <img src="docs/brand/logo-mark-light.svg" alt="The MapCairn logo: a stack of four uneven stones" width="96" height="96">
  </picture>
</p>

# MapCairn

**Mark the way.**

[![CI](https://github.com/MapCairn/mapcairn/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/MapCairn/mapcairn/actions/workflows/ci.yml)
[![GitHub Release](https://img.shields.io/github/v/release/MapCairn/mapcairn)](https://github.com/MapCairn/mapcairn/releases)
[![npm version](https://img.shields.io/npm/v/@mapcairn/sdk)](https://www.npmjs.com/package/@mapcairn/sdk)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/16543/badge)](https://www.bestpractices.dev/projects/16543)
[![Sponsor MapCairn](https://img.shields.io/badge/sponsor-MapCairn-ea4aaa?logo=githubsponsors)](https://github.com/sponsors/MapCairn)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/MapCairn/mapcairn/badge)](https://scorecard.dev/viewer/?uri=github.com/MapCairn/mapcairn)

**MapCairn is an open-source SDK for maps: MapLibre, with the interface built in.** Five packages put a finished interface on MapLibre GL JS, for developers who want a good map in their product without building the controls around it. The interface is one standard custom element, `<mapcairn-map>`, so it works in any framework or none: anywhere HTML and JavaScript run. It has search, measuring and drawing tools, a layers panel and a design system that targets WCAG 2.2 AA in a light and a dark theme. Open data layers are written as data, and every service the map talks to sits behind a small interface, so it can be replaced or faked in a test. The reference site has no accounts, sets no cookies and counts only cookieless page views ([`PRIVACY.md`](PRIVACY.md)), and it is in English.

This repository also holds the playground, a reference site built from the SDK's packages.

```bash
npm install @mapcairn/sdk maplibre-gl
```

[`@mapcairn/sdk`](https://www.npmjs.com/package/@mapcairn/sdk) is the umbrella package on npm. It needs `maplibre-gl` 6.21 or later, and nothing else installed beside it. An app that builds its own bundle also needs an ESM bundler that handles CSS imports (tested with Vite) and a TypeScript `moduleResolution` of `bundler`, `node16` or `nodenext`; a page with no build step serves files copied from the package instead. [Supported versions](https://docs.mapcairn.org/guides/supported-versions/) lists what is tested, [Use the element in a plain HTML page](#use-the-element-in-a-plain-html-page) shows a whole page, and [Embed a map](#embed-a-map) a whole app with a bundler.

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/playground-dark.png">
    <img src="docs/images/playground-light.png" alt="The playground showing Africa with the earthquakes layer turned on for the past week and a straight line drawn from Angola to Kenya with the Draw tool, 3,448 kilometers long, with the search box and toolbar at the top left, the Draw panel at the bottom and the map credits open at the bottom right" width="100%">
  </picture>
</p>

The playground in its light and dark themes, with the earthquakes layer on and a line drawn. Map data and tile credits are in [`ATTRIBUTIONS.md`](ATTRIBUTIONS.md).

**Status:** stable. A `1.x` release only adds to the public API, apart from the parts marked `@beta`, and a breaking change needs a new major version, so a caret range is safe to use. The [changelog](CHANGELOG.md) says what each release changes, and [what counts as the public API](https://docs.mapcairn.org/guides/public-api/) says what is covered.

## Use the element in a plain HTML page

The shortest route is a page with no build step and no script of its own. Copy the files of `@mapcairn/sdk/browser` out of the installed package into a folder your site serves, here `mapcairn/`.

```bash
mkdir -p mapcairn
cp node_modules/@mapcairn/sdk/dist/browser.css node_modules/@mapcairn/sdk/dist/browser.js node_modules/@mapcairn/sdk/dist/browser-*.js mapcairn/
```

Then load the stylesheet and the module that registers the element, and write the tag:

```html
<!doctype html>
<html lang="en-US">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>My map</title>
    <link rel="stylesheet" href="/mapcairn/browser.css" />
    <link rel="stylesheet" href="/page.css" />
    <script type="module" src="/mapcairn/browser-element.js"></script>
  </head>
  <body>
    <mapcairn-map latitude="-33.92" longitude="18.42" zoom="11" label="Cape Town" tools="draw settings"></mapcairn-map>
  </body>
</html>
```

`page.css` gives the map its height and removes the body margin, because the SDK sets neither:

```css
html,
body {
  height: 100%;
  margin: 0;
}

mapcairn-map {
  height: 100%;
}
```

This draws the built-in basemaps, zoom and compass controls, the credits, the scale, the draw tool (which also measures) and settings, and needs no provider. The default basemaps come from `https://tiles.openfreemap.org`, which a visitor's browser contacts as soon as the map draws. [A map on a server-rendered page](https://docs.mapcairn.org/guides/browser-route/) says which files to serve, how to give the element providers and layers, and which Content Security Policy to use, and [`examples/browser`](examples/browser/README.md) is a page that runs under it.

## Embed a map

The install command at the top of this page installs `@mapcairn/sdk`. It is the one package most apps need: it holds the whole SDK, with one stylesheet and two import paths, the map element's definition from the root and the MapLibre adapter that draws the map from a subpath. `maplibre-gl` is a required peer, because the adapter needs the engine, so a strict package manager wants it listed in that command.

`@mapcairn/sdk` re-exports `core`, `map` and `theme` from its root, and the MapLibre adapter at `@mapcairn/sdk/adapter-maplibre`. Its root never imports the engine, so an app that does not import the subpath carries none. Its stylesheet is the three the packages ship, in order: tokens, the map's, the engine's. The individual packages are the advanced option, for a host that wants fewer dependencies: `core` has no React or browser dependency, `theme` installs without the interface, and the adapter is a package of its own (see [Packages](#packages)). [`packages/sdk/README.md`](packages/sdk/README.md) lists the entry points and says how to keep one copy of a package when you also list it directly.

A map that shows is three files in a Vite project: the page, a style sheet that gives the map a height, and the entry file. Together they are a whole app. It draws a `<mapcairn-map>` element, with the interface around the map and buttons to draw, find your position and change the settings, and builds its services with `createBrowserServices` and the MapLibre adapter. The adapter needs the URL of the engine's worker file, which in a Vite app is the bundler's own worker URL import.

`index.html`:

```html
<!doctype html>
<html lang="en-US">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>My map</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

`src/page.css`. The SDK ships no base stylesheet, so the page gives the map its height and removes the body margin; without these the map is zero pixels high and nothing shows:

```css
html,
body,
#root {
  height: 100%;
  margin: 0;
}

mapcairn-map {
  display: block;
  height: 100%;
}
```

`src/main.ts`:

```ts
/// <reference types="vite/client" />
import "@mapcairn/sdk/styles.css";
import "./page.css";
import { defineMapCairnElement, type MapCairnMapElement } from "@mapcairn/sdk";
import { createMapLibreMapAdapter } from "@mapcairn/sdk/adapter-maplibre";
import { createBrowserServices } from "@mapcairn/sdk/browser-services";

const createMapAdapter = () =>
  createMapLibreMapAdapter({
    loadWorkerUrl: async () => {
      const worker = await import(
        "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"
      );
      return worker.default;
    },
  });

function createMap(): MapCairnMapElement {
  defineMapCairnElement();
  const map = document.createElement("mapcairn-map") as MapCairnMapElement;
  map.setAttribute("latitude", "-33.92");
  map.setAttribute("longitude", "18.42");
  map.setAttribute("zoom", "11");
  map.setAttribute("tools", "draw locate settings");
  map.services = createBrowserServices({ createMapAdapter });
  return map;
}

const root = document.getElementById("root");
if (!root) {
  throw new Error("The page has no #root element.");
}
root.append(createMap());
```

The first line of `main.ts`, `/// <reference types="vite/client" />`, gives TypeScript the types of the `?worker&url` import and of a plain CSS import. Vite's `vanilla-ts` template (`npm create vite@latest -- --template vanilla-ts`, whose `index.html` and `src/main.ts` you replace with the two above) already gives TypeScript the `vite/client` types, so the line is only needed when your project does not. Without the types, `tsc --noEmit` reports TS2307 for the worker import, always, and TS2882 for `import "./page.css"` when `noUncheckedSideEffectImports` is on, as it is by default in the TypeScript 7.0 checked here.

`createBrowserServices` fills the ports a browser can fill: the device's position, the clipboard, files, the system theme, the page address and settings kept between visits. It brings no search, suggestion or routing service, because whose to use is your decision, so the interface offers neither search nor directions until you pass a provider, and nothing but the map is requested. It keeps settings in `localStorage` under `mapcairn:` and writes the view to the address after the `#`; pass your own `settings` or `url` to change that. Another bundler must serve `maplibre-gl/dist/maplibre-gl-worker.mjs` as a same-origin file and resolve `loadWorkerUrl` to its address. The adapter makes no request until a map mounts, and then asks only for what the basemap names. The basemap shown follows the theme: the element draws the built-in catalog's Bright in the light theme and Fiord in the dark theme, so the map and its placeholder color agree in both. Both are served by a public tile provider (OpenFreeMap), so choose the basemap whose terms and privacy you accept. To show one basemap in every theme, set the `basemap` attribute to its id; an id the catalog does not hold is a `MapCairnError`, reported as a `mapcairn-error` event.

Under a strict Content Security Policy, this page needs only the default basemaps' origin (Bright and Fiord share it), `https://tiles.openfreemap.org`, in `connect-src` and `img-src`, with the worker served from the page's own origin. A policy line to start from. The release's consumer check builds this page from the blocks above as written and runs it in Chromium under exactly this line, with the default basemap's real Bright style document and stand-in tiles, sprite and glyphs answered locally. It fails on any violation, and fails if the page still draws with `https://tiles.openfreemap.org` taken out of `connect-src` or `'self'` out of `worker-src`. The `img-src` entry is not proved by it: Bright's layers load no raster tiles and taking the origin out raised no violation, so it stays for a basemap that does.

```text
default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: https://tiles.openfreemap.org; font-src 'self'; connect-src 'self' https://tiles.openfreemap.org; worker-src 'self' blob:
```

[Content Security Policy](https://docs.mapcairn.org/guides/content-security-policy/) says what each directive is for, including when `worker-src` needs `blob:`.

[Show a real map](https://docs.mapcairn.org/guides/extending/#show-a-real-map) says what the adapter needs from another bundler and from a server-rendered build. A test compiles `main.ts` as written, and the release's consumer check builds this page's blocks as written and draws the map from them in Chromium under the policy line above. Plain Vite and Chromium only: other bundlers and browsers are not tried.

[`examples/embed`](examples/embed/README.md) is a larger app on the fakes: two themed maps drawn with the `<mapcairn-map>` element, with a search provider and layers of its own, written against `core`, `map` and `theme` directly, so that CI proves their entry points. A test fails if the app above imports a name that its package's public API report does not list, and another compiles the block as an outside app would write it. [Extending MapCairn](https://docs.mapcairn.org/guides/extending/) lists what an app provides around it, including the font, which the app above leaves to the system. Whether the SDK should ship base styles or stable alias properties for theming is not decided.

The SDK does not depend on the playground's framework. `<mapcairn-map>` is a standard custom element, so it works in any framework or none, anywhere HTML and JavaScript run: a page sets properties on it and listens to its `mapcairn-*` events. CI draws a plain HTML page and a plain Vite app in a browser ([`examples/browser`](examples/browser/README.md) and the app above, in the consumer check), and builds and tests a Vite app that draws the element from React 19 ([`examples/embed`](examples/embed/README.md), with a DOM test rather than a browser). [Embed a map](https://docs.mapcairn.org/guides/embed-a-map/#typed-use-in-a-framework) has a type declaration for the common front-end frameworks, which CI type-checks. A framework that sets an object as a property only on an element that is already defined, as React does, needs `defineMapCairnElement()` called before its first render. The playground is a Hono app on Cloudflare Workers with no UI framework, and no SDK package imports React. The SDK's styles are compiled to plain stylesheets, so it needs no vanilla-extract plugin. `@mapcairn/sdk/browser` is the route for a page with no bundler; [A map on a server-rendered page](https://docs.mapcairn.org/guides/browser-route/) says how. [Use the map from Blazor](https://docs.mapcairn.org/guides/blazor/) was tried in a Blazor Web App on .NET 10 ([`examples/blazor`](examples/blazor/README.md), built and driven in Chromium by hand; CI does not run it). `core` and the adapter also work without the SDK's interface, as [`examples/headless`](examples/headless/README.md) shows in plain TypeScript. [Serving MapCairn from IIS](https://docs.mapcairn.org/guides/serving-from-iis/) covers serving the SDK from IIS and a server-rendered page; it was checked against Microsoft's documentation and not run on a Windows server.

## Try the playground

The playground at [mapcairn.org/map](https://mapcairn.org/map) is a complete map built from the SDK's packages, and it is where the SDK is shown working and where its browser tests run. Search for a place, draw a shape or a line and read its length or area, turn on an open data layer such as earthquakes or rainfall, change the units and the theme in Settings, and open Help to find the About block that links back here. The recording below searches for a place, turns on the earthquakes layer for the past week, draws a line and opens the map credits.

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/playground-demo-dark.gif">
    <img src="docs/images/playground-demo.gif" alt="A recording of the playground: a search box suggests places, the earthquakes layer is turned on for the past week in Layers, a line is drawn across Africa with the Draw tool and the map credits are opened" width="100%">
  </picture>
</p>

## What the SDK adds to a map renderer

**A finished interface.** Search with optional suggestions as you type, zoom and compass controls, a bottom sheet that becomes a side panel on wide screens, measuring, drawing and editing shapes with GeoJSON, CSV and WKT import and export, directions through your own routing provider, a layers panel with keys, feature cards, saving the map as an image, and links that carry the view, the basemap, the layers and drawn shapes.

**Layers as data.** A layer is one definition: a feed, raster or vector tiles, a heatmap, or a query for what is in view. The SDK draws it, builds its key, card and list, keeps words beside every color, and validates the definition. A host can list its layers or load them at runtime, and a runtime definition that fails validation is left out with the reasons. See [A layer is data](#a-layer-is-data) below.

**Accessibility.** WCAG 2.2 AA is the target in both themes, every gesture has a keyboard or single-tap equivalent, announcements go through one live region, and the layout mirrors for right-to-left languages.

**Privacy.** Apart from the basemap, nothing is requested until a person asks: a layer loads when it is turned on, a search when it is submitted, an address or a route when one is asked for. The exception is search suggestions, which a host may turn on and which send the text typed so far. The SDK has no accounts and no tracking, and the panels that say what is sent to a provider take the host's own wording, with neutral defaults that name no provider.

**Ports and fakes.** The interface never imports MapLibre or an adapter, and reaches a browser service only through a port. Search, suggestions, routing, geolocation, storage, the clipboard, URL state, layers and the map engine are small interfaces (ports), each with an in-memory fake and a shared contract suite. You can test the whole interface without WebGL or a network, and check your own adapter against the same suite as the fake.

**A design system.** Typed tokens only, light and dark themes, one accent for the chrome and a small set of map color roles beside it, IBM Plex Sans and Phosphor icons. The contrast of every token pair is calculated in a test, and a style scanner rejects raw colors, off-scale spacing and unnamed controls.

**Translation.** The interface's text is looked up by key in a message catalog, so a host can translate or replace it, in a language written left to right or right to left. A host can also translate its layer templates, unit symbols, coordinate words and its own definition labels. The SDK sets the page direction from the language tag, formats numbers, lists and days for the language, reads coordinates typed with other digits, isolates coordinates and names inside right-to-left text, and adjusts type tracking and line height for non-Latin scripts. English is the only language the SDK and the reference site support; a host supplies its own catalog for any other language, and a font for a script IBM Plex Sans does not cover. Settings offers a choice when a host offers more than one language. The [translation guide](https://docs.mapcairn.org/guides/translate-the-sdk/) says what the SDK supplies, what a host supplies and what is not covered.

**Server rendering.** The map host, chrome, sheet and readout are tested to render no style attributes on the server, so a server-rendered page can keep a Content Security Policy with no `unsafe-inline`. The playground renders its page and a placeholder of the chrome on the server; the map itself is drawn in the browser. The [Content Security Policy guide](https://docs.mapcairn.org/guides/content-security-policy/) lists what a host page needs.

**Pure, tested logic.** Geometry, measurement, formatting, URL state and the surface state machine are plain functions with no DOM, and the readers of untrusted text (WKT, shape files, coordinates and share links) have property-based tests.

## A layer is data

This is a whole raster tile layer. The key, the opacity control, the credit and the privacy and Content Security Policy checks come from it.

```ts
import type { TileLayerDefinition } from "@mapcairn/sdk";

const example: TileLayerDefinition = {
  id: "example-overlay",
  name: "Example overlay",
  description: "What the overlay shows, in one sentence.",
  group: "Imagery",
  attribution: [{ text: "Example provider", href: "https://example.org/" }],
  controls: [{ kind: "opacity", id: "opacity", label: "Opacity", default: 0.8 }],
  source: {
    kind: "tiles",
    tiles: "https://tiles.example.org/{z}/{x}/{y}.png",
    tileSize: 256,
    maxZoom: 12,
  },
};

export default example;
```

Feeds, polygons and lines with patterns, heatmaps, vector tiles and queries for what is in view work the same way: see [Extending MapCairn](https://docs.mapcairn.org/guides/extending/). [Serving layers to MapCairn](https://docs.mapcairn.org/guides/serving-layers/) has worked layers for OGC API Features, WMS and WMTS services.

## When MapCairn fits, and when it does not

It fits a team that:

- wants a complete, accessible map interface in its pages, as one element, rather than a blank canvas;
- shows open data from providers the browser can reach directly, and wants each layer requested only when a person turns it on;
- wants to test its map interface without a browser or WebGL, against fakes;
- can ship its app under Apache-2.0, which allows commercial use and asks only that you keep the license and notices (see [License](#license)).

It is not the right choice today if you need:

- a hosted service, a dataset or accounts. MapCairn is code: you choose each provider (tiles, search, routing) and its terms, and you host the app;
- GIS analysis. MapCairn is not a GIS analysis engine: it measures, draws and has geometry helpers, but does no overlay analysis or geoprocessing;
- a map engine other than MapLibre GL JS, or tilt, terrain and 3D buildings;
- to mount it in a page without React with `0.2.0` or an earlier release, or to reach layers behind a login;
- your own font with `0.2.0` or an earlier release, colors beyond the 14 interface roles, clustering of dense points or offline use.

A map renderer on its own leaves every interface decision to you, which is the better choice when your interface has little in common with a map application. The [capability matrix](https://docs.mapcairn.org/guides/capability-matrix/) lists what MapCairn has, partly has and lacks, with the issue for each gap that has one, and [`ROADMAP.md`](ROADMAP.md) says what comes next.

## Run the playground from source

This is for working on MapCairn itself, not for using it in an app. You need Node 24 or newer and pnpm 12.25.1 or newer, which the repository's `engines` require.

```bash
git clone https://github.com/MapCairn/mapcairn.git
cd mapcairn
pnpm install
pnpm run dev
```

`pnpm run dev` serves the playground on port 5173. `pnpm --filter @mapcairn/example-embed run dev` runs the example app instead, and `pnpm --filter @mapcairn/docs run dev` serves the documentation site on port 4410. [`CONTRIBUTING.md`](.github/CONTRIBUTING.md) lists the checks.

## How it is checked

| What                  | How it is checked                                                                                                                                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The playground        | It is built from the SDK packages and is what the browser tests run against, on desktop and mobile Chromium, with a subset of the tests (basemap, keyboard, sheet and app shell among them) also on iPhone WebKit, and in a right-to-left layout. |
| The example app       | It imports the SDK by package name only, and is type-checked, built and tested on every pull request, so a missing export or build step fails CI.                                                                                                 |
| Coverage              | `pnpm run test:coverage` fails below 95% of statements, branches, functions and lines across the SDK packages, and below 80% across the scripts.                                                                                                  |
| Ports                 | Each port has one contract suite, run against its fake and, where the playground has one, its real adapter.                                                                                                                                       |
| Accessibility         | Automated axe checks for WCAG 2.0 A and AA and WCAG 2.1 and 2.2 AA run in the required `e2e` check on every pull request.                                                                                                                         |
| Security and licenses | CodeQL, a secret scan, OpenSSF Scorecard, and a lint check that every production dependency of an SDK package has a permissive license.                                                                                                           |

## Packages

Most apps install only `@mapcairn/sdk`. The packages inside it are published on their own too, and each is the advanced option, for a host that wants fewer dependencies or only one piece. A host that brings its own interface can use just `core`, the adapter and the adapter's peer `theme`, with no React: [Build a map without React](https://docs.mapcairn.org/guides/without-react/).

| Package                                                             | Provides                                                                                                                                      |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@mapcairn/sdk`](packages/sdk/README.md)                           | Recommended. Everything below from one install and one import, with one stylesheet                                                            |
| [`@mapcairn/core`](packages/core/README.md)                         | Inside the SDK. The port interfaces, pure logic, basemap definitions, fakes and contract suites. No React, no browser globals                 |
| [`@mapcairn/map`](packages/map/README.md)                           | Inside the SDK. The map element, `<mapcairn-map>`: chrome, sheet and panels, tools, and the server skeleton                                   |
| [`@mapcairn/theme`](packages/theme/README.md)                       | Inside the SDK. The typed design tokens and their contrast calculations                                                                       |
| [`@mapcairn/adapter-maplibre`](packages/adapter-maplibre/README.md) | Inside the SDK, at `@mapcairn/sdk/adapter-maplibre`. The MapLibre GL JS map adapter and its engine styles. `maplibre-gl` is a peer dependency |

`packages/web` is the playground, called the reference host in the rest of the documentation.

## Documentation

**Docs for your agent:** [connect your coding agent to the documentation](https://docs.mapcairn.org/guides/use-the-docs-from-a-coding-agent/), so it can search the guides and the API reference as it works.

The [documentation site](https://docs.mapcairn.org/) is built from [`sites/docs`](sites/docs) and served at its own hostname, `docs.mapcairn.org`. Start with its [Get started](https://docs.mapcairn.org/) page. The [Storybook workbench](https://storybook.mapcairn.org/) draws the map element's interface state by state. It also holds a page for each common task, the API reference generated from the packages, the roadmap, a changelog page for each release, a troubleshooting page and a [blog](https://docs.mapcairn.org/blog/) for announcements, and it searches its own text in the browser. Its pages are available as Markdown, one file each, in [`/llms.txt`](https://docs.mapcairn.org/llms.txt) (an index with each page's size, and the full text split by area into files of at most 150,000 bytes; [`/llms-full.txt`](https://docs.mapcairn.org/llms-full.txt) lists those files and holds no page text), and as data in [`/pages.json`](https://docs.mapcairn.org/pages.json) and [`/api.json`](https://docs.mapcairn.org/api.json). The guides for people who use or extend the SDK or the reference site are its pages, and the links below go to them; the site builds its Architecture and Design system pages from `ARCHITECTURE.md` and `DESIGN.md`, which stay in the repository, cutting each by section into an overview and shorter pages. The rows with a file name are files in the repository.

| Document                                                                                        | Covers                                                                                                                  |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| [`ARCHITECTURE.md`](ARCHITECTURE.md)                                                            | Layers, ports and adapters, the map adapter, adding an adapter                                                          |
| [`DESIGN.md`](DESIGN.md)                                                                        | Tokens, layout slots, accessibility contracts and the lint rules                                                        |
| [The public API](https://docs.mapcairn.org/guides/public-api/)                                  | What counts as the SDK's public API beyond its exports, the API reports and how a change is classed                     |
| [Embed a map](https://docs.mapcairn.org/guides/embed-a-map/)                                    | What each part of the Get started app does, and a Content Security Policy to start from; the product page links it      |
| [Extending MapCairn](https://docs.mapcairn.org/guides/extending/)                               | Embedding the SDK, and adding a basemap, a data layer, a search or routing provider, an adapter                         |
| [Layer definitions](https://docs.mapcairn.org/guides/layer-definitions/)                        | What a data layer definition holds, with a working example for each kind of layer                                       |
| [What the Apache-2.0 license means for your project](https://docs.mapcairn.org/guides/license/) | What Apache-2.0 means for your project, for people who know MIT and GPL-3.0                                             |
| [Translate the SDK](https://docs.mapcairn.org/guides/translate-the-sdk/)                        | Another language, a choice of languages, translating definitions, your own message-format library                       |
| [Serving layers to MapCairn](https://docs.mapcairn.org/guides/serving-layers/)                  | Which layer kind to serve from your own server, what each costs, and OGC API Features, WMS and WMTS layers              |
| [Content Security Policy](https://docs.mapcairn.org/guides/content-security-policy/)            | The Content Security Policy a page hosting the SDK needs, and why                                                       |
| [A map on a server-rendered page](https://docs.mapcairn.org/guides/browser-route/)              | `@mapcairn/sdk/browser` on a plain or server-rendered page: the files to serve, the height and labels, fonts and limits |
| [Use the map from Blazor](https://docs.mapcairn.org/guides/blazor/)                             | The element in a Blazor Web App on .NET 10: render modes, options, events, enhanced navigation and fingerprinted files  |
| [Serving MapCairn from IIS](https://docs.mapcairn.org/guides/serving-from-iis/)                 | Serving a build of the SDK from IIS and from a server-rendered page such as a Razor page                                |
| [Using the reference site](https://docs.mapcairn.org/guides/using-the-reference-site/)          | Using the playground: search, saving the map, choosing between features, drawing, import and export                     |
| [Capability matrix](https://docs.mapcairn.org/guides/capability-matrix/)                        | What a GIS application needs, what MapCairn has, partly has or lacks, and the issue for each gap                        |
| [Performance](https://docs.mapcairn.org/guides/performance/)                                    | What was measured for Lighthouse, what was tried and what was left alone                                                |
| [`docs/guides/product-captures.md`](docs/guides/product-captures.md)                            | How the product page's pictures of the playground are taken again, their budgets and their credits                      |
| [`docs/guides/working-with-agents.md`](docs/guides/working-with-agents.md)                      | Using a coding agent on this repository: what each one reads and how to start                                           |
| [`docs/guides/personal-preferences.md`](docs/guides/personal-preferences.md)                    | Keeping your own working style for a coding agent in a git-ignored file, not in the shared rules                        |
| [`docs/guides/personas.md`](docs/guides/personas.md)                                            | Who MapCairn is for: personas, their top tasks, adoption journeys and the evidence behind them                          |
| [`docs/plans/`](docs/plans/README.md)                                                           | Numbered plans for work not yet built                                                                                   |
| [`GOVERNANCE.md`](.github/GOVERNANCE.md)                                                        | The maintainer role, how decisions are made, and what is not yet covered                                                |
| [`ROADMAP.md`](ROADMAP.md)                                                                      | What the project intends to do in the next twelve months, and what it will not do                                       |
| [`docs/assurance-case.md`](docs/assurance-case.md)                                              | Security requirements, trust boundaries, threat model and the evidence for each                                         |
| [`AGENTS.md`](AGENTS.md)                                                                        | Working rules for people and AI changing the code                                                                       |

## Contributing, security and conduct

Ask a question in [Discussions](https://github.com/MapCairn/mapcairn/discussions), and report a bug or propose a change in the [issue tracker](https://github.com/MapCairn/mapcairn/issues). Report a security problem privately, as [`SECURITY.md`](.github/SECURITY.md) explains, not in an issue.

See [`CONTRIBUTING.md`](.github/CONTRIBUTING.md) for checks and conventions, [`GOVERNANCE.md`](.github/GOVERNANCE.md) for who decides what, [`ROADMAP.md`](ROADMAP.md) for what is planned and what is not, [`SECURITY.md`](.github/SECURITY.md) for private vulnerability reporting (with the [assurance case](docs/assurance-case.md)), [`CODE_OF_CONDUCT.md`](.github/CODE_OF_CONDUCT.md) for community expectations and [`ACCESSIBILITY.md`](.github/ACCESSIBILITY.md) for what the project commits to on accessibility, how it checks it and what is not yet done.

Everyone is welcome to use the coding agent they prefer, and the same rules in [`AGENTS.md`](AGENTS.md) apply to all of them. [`docs/guides/working-with-agents.md`](docs/guides/working-with-agents.md) lists what Claude Code, Codex, OpenCode, GitHub Copilot, Antigravity, Cursor and Qwen Code read, as checked against their documentation, how to start, and what has not been tried.

## Maintenance

MapCairn has one maintainer. Known bugs get fixed, vulnerabilities are patched and dependencies are updated as needed. Features and questions are taken up when there is time, so there can be quiet periods. [The security policy](.github/SECURITY.md) says which versions get security fixes and how a report is handled.

## Sponsor MapCairn

MapCairn is free and stays free, and it is built and kept up by one maintainer. If your company ships a product on it, please [sponsor MapCairn on GitHub](https://github.com/sponsors/MapCairn). Commercial use is what keeps the project maintained: your sponsorship pays for releases, security fixes, accessibility work and the documentation that your own team relies on. A monthly sponsorship is easy to put on a company card, and GitHub issues a receipt for it. Individuals are just as welcome, and a one-off coffee on [Buy Me a Coffee](https://buymeacoffee.com/mapcairn) helps too.

Sponsoring buys no features, priority or access: the code, the documentation and the reference site are the same for everyone.

## How AI is used

Much of the code, tests and documentation in MapCairn is written with AI coding agents, which are built on large language models (LLMs). The maintainer directs that work and is responsible for what is merged. Every change goes through a pull request and has to pass the same required checks, whoever or whatever wrote it. A commit that an AI tool helped write can name the tool in a `Co-Authored-By` trailer, but not every such commit has one.

## License

MapCairn is licensed under [Apache-2.0](LICENSE), an open-source license that allows commercial use, and each SDK package (`packages/core`, `packages/map`, `packages/theme`, `packages/adapter-maplibre` and `packages/sdk`) carries its own copy and a `NOTICE` file. If you redistribute the SDK, with or without changes, include a copy of the license and the NOTICE file, keep its copyright, patent and attribution notices, and say which files you changed. You do not have to publish the source of an app you build with it. [What the license means for your project](https://docs.mapcairn.org/guides/license/) says it in plain words and is not legal advice.

The SDK packages depend only on permissively licensed packages (MIT, BSD, Apache-2.0, ISC and similar), and `pnpm run lint` fails when a new production dependency of one has any other license.

See [`ATTRIBUTIONS.md`](ATTRIBUTIONS.md) for software and basemap credits and [`PRIVACY.md`](PRIVACY.md) for the privacy policy.
