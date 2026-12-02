---

title: Get started with the MapCairn SDK
sidebar_label: Get started
description: Install the MapCairn SDK and draw a working map with the map element, first in a plain HTML page and then in a Vite app, with every file on this page.
slug: /
---

# Get started

A cairn is a pile of stones that walkers add to, marking the way for whoever comes next.

Draw a map with the SDK's interface around it and run it on your machine, first in a plain HTML page and then in a Vite app. The map is a `<mapcairn-map>` element: a standard custom element that your page gives properties and listens to. Because it is a standard element, it is built to work wherever custom elements do, and the SDK needs no front-end framework. It is tested in a plain HTML page and in a Vite app with React. Checks for Vue, Svelte and Angular are being added.

This page describes the element, which is in releases after `0.2.0`, not in `0.2.0` or any earlier release. Those releases drew the interface with React components, and [Migrate from 0.2.0 to the map element](guides/migrate-to-the-element.md) says what to change in an app that used them.

The Vite code on this page is compiled in CI against the built packages. It uses [`defineMapCairnElement`](api/map/defineMapCairnElement.md), the [`MapCairnMapElement`](api/map/MapCairnMapElement.md) type, [`createFakeServices`](api/core/createFakeServices.md) and [`createMapLibreMapAdapter`](api/adapter-maplibre/createMapLibreMapAdapter.md).

## Before you start

You need Node 24 or newer, npm 11 or newer and a browser. The SDK needs `maplibre-gl` 6.18 or later. An app that builds its own bundle also needs an ESM bundler that handles CSS imports (tested with Vite) and a TypeScript `moduleResolution` of `bundler`, `node16` or `nodenext`. A plain HTML page needs no bundler. Neither route needs a front-end framework, and the SDK has no React dependency.

## A plain HTML page

This route has no build step and no script of your own. Make an empty folder, install the SDK in it, and copy the files of `@mapcairn/sdk/browser` out of the package into a `mapcairn` folder that your page will serve:

```bash
mkdir my-map
cd my-map
npm install @mapcairn/sdk maplibre-gl
mkdir mapcairn
cp node_modules/@mapcairn/sdk/dist/browser.css node_modules/@mapcairn/sdk/dist/browser.js node_modules/@mapcairn/sdk/dist/browser-*.js mapcairn/
```

Copy every one of them: the modules load each other, and the map's engine loads from the same folder. [A map on a plain or server-rendered page](guides/browser-route.md) says more about these files. Then add the page, and a style sheet that gives the map its height and removes the body margin, because the SDK sets neither. Without a height the map is zero pixels high and nothing shows.

`index.html`:

```html
<!doctype html>
<html lang="en-GB">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>My map</title>
    <link rel="stylesheet" href="/mapcairn/browser.css" />
    <link rel="stylesheet" href="/page.css" />
    <script type="module" src="/mapcairn/browser-element.js"></script>
  </head>
  <body>
    <mapcairn-map latitude="-33.92" longitude="18.42" zoom="11" label="Cape Town" tools="measure settings"></mapcairn-map>
  </body>
</html>
```

`page.css`:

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

Serve the folder with any static file server that sends `.js` files with a JavaScript media type, and open it. `npx vite` run in the folder is one, as `examples/browser` does with Vite; it prints the address to open. You should see a map of Cape Town on the Bright basemap, or Fiord in the dark theme, with zoom buttons, a compass, a scale, a credits button, and buttons for measuring and for settings. Besides the files you served, the page requests only the basemap's files from `https://tiles.openfreemap.org`. The `browser-element.js` module registers the element, so the tag needs nothing else; search, directions and the other tools that need a provider are added by [giving the element a `services` object](guides/browser-route.md#options-attributes-and-events). A strict [Content Security Policy](guides/content-security-policy.md#the-browser-route) needs `worker-src blob:`.

## An app with Vite

The same element works in an app that builds its own bundle. This app has three files and a search box at the top.

### Install

Make a Vite project in a new, empty folder that is not inside another project, then add the SDK:

```bash
npm create vite@latest my-map -- --template react-ts
cd my-map
npm install @mapcairn/sdk maplibre-gl
```

The template adds React and files this app does not use, and this app does not use React. Delete `src/App.tsx`, `src/App.css` and `src/index.css`.

`@mapcairn/sdk` is the one package most apps need. The map element's definition comes from its root, and the MapLibre adapter that draws the map comes from `@mapcairn/sdk/adapter-maplibre`. An adapter connects the SDK to one outside thing, here the MapLibre map engine; the SDK describes each such thing (the map, search, storage) as a port, an interface, and an adapter implements it. An app that never imports the subpath carries no map engine. `maplibre-gl` is a required peer, so a strict package manager wants it listed.

### Write the three files

Replace the template's `index.html` and `src/main.tsx` with these, and add `src/page.css`.

`index.html`:

```html
<!doctype html>
<html lang="en-GB">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>My map</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

The SDK ships no base stylesheet, so `src/page.css` gives the map its height and removes the body margin. Without it the map is zero pixels high and nothing shows:

`src/page.css`:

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

The entry file builds the app's adapters once, in `services` (the composition root: the one place that decides which adapter fills each port), registers the element, and hands the element its services. The MapLibre adapter needs the address of the engine's worker file, which in a Vite app is the bundler's own worker URL import:

`src/main.tsx`:

```tsx check
/// <reference types="vite/client" />
import "@mapcairn/sdk/styles.css";
import "./page.css";
import {
  createFakeServices,
  defineMapCairnElement,
  type MapCairnMapElement,
} from "@mapcairn/sdk";
import { createMapLibreMapAdapter } from "@mapcairn/sdk/adapter-maplibre";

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
  map.setAttribute("tools", "search");
  map.services = createFakeServices({ createMapAdapter });
  return map;
}

const root = document.getElementById("root");
if (!root) {
  throw new Error("The page has no #root element.");
}
root.append(createMap());
```

The attributes set the starting view and name the tools to add: here only search. The element draws zoom buttons, a compass, the map credits and a scale without being asked, and draws nothing else until you name it in `tools`. It waits for `services` before it draws, so set it after the element exists. [Embed a map](guides/embed-a-map.md) explains the rest of the file.

### Add the font (optional)

The SDK's design uses IBM Plex Sans Variable. Without it the interface uses your system's font through the fallback stack, and that is a fine place to start. The SDK's `tokens.css` already declares a fallback face matched to Plex's metrics, so loading the font later moves the layout very little. To load Plex, add the font package and import its stylesheet in `src/main.tsx`, above the SDK's:

```bash
npm install @fontsource-variable/ibm-plex-sans
```

```ts check
import "@fontsource-variable/ibm-plex-sans/wght.css";
import "@mapcairn/sdk/styles.css";
```

The design uses the Latin and Latin Extended subsets at weights 400 and 600. The package's `wght.css` declares more subsets and weights, and the browser fetches only the files a page's text needs. Vite copies the font files into your build with the rest of your assets and rewrites the stylesheet to point at them. If you serve the page with a strict Content Security Policy, the files must come from your own origin (`font-src 'self'`) or from an origin your `font-src` allows; [Embed a map](guides/embed-a-map.md) has a policy to start from. [Theme the interface](tasks/theme-the-interface.md) covers the rest of the theme.

### Run it

```bash
npm run dev
```

Open the address Vite prints. You should see a map of Cape Town on the light basemap, Bright, with a "Search places" box at the top left, zoom buttons, a compass, a scale and a credits button. You can drag and zoom the map, and use the arrow keys when it has focus. Search shows sample results, because the services here are the SDK's in-memory fakes, and so is the theme: the fake reports a light theme, so the basemap stays Bright, even on a device set to dark, until [the page follows the system](tasks/follow-the-system-theme.md). The only requests the page makes are for the basemap, from `https://tiles.openfreemap.org`.

The credits button opens the map credits that the basemap's providers ask for, so they stay on the map when you publish it.

If the map stays blank, check that `src/page.css` is imported and that no other style sets the height of `#root`. [Troubleshooting](troubleshooting.md) lists the messages, including the one for a browser with no WebGL 2 context, and the fix for each.

## In a front-end framework

The element is the same in a framework. Register it with `defineMapCairnElement()` before the first render, set `services` and the other objects as properties, and listen to the `mapcairn-*` events. React 19 sets properties on a custom element and listens to its events, so the element needs no wrapper there: [`examples/embed`](https://github.com/MapCairn/mapcairn/tree/main/examples/embed) is a React app that draws two maps with it and runs in CI, and [Host the map on a server-rendered page](tasks/host-on-a-server-rendered-page.md#in-a-react-app) has what to do in React. Checks for Vue, Svelte and Angular are being added.

## Where to go next

- Each task has a page that builds on this app: [choose a basemap](tasks/choose-a-basemap.md), [add a data layer](tasks/add-a-layer.md), [draw and edit shapes](tasks/draw-shapes.md), [theme the interface](tasks/theme-the-interface.md), [switch between light and dark](tasks/follow-the-system-theme.md), [translate the interface](tasks/translate-the-interface.md) and [host the map on a server-rendered page](tasks/host-on-a-server-rendered-page.md).
- [A map on a plain or server-rendered page](guides/browser-route.md) covers the plain HTML route: the files to serve, the options, the providers and the policy.
- [Embed a map](guides/embed-a-map.md) says what each part of `main.tsx` does, how another bundler serves the worker file and which Content Security Policy to start from.
- [Extending MapCairn](guides/extending.md) lists what an app provides around the SDK and how to add a basemap, a data layer, a search or routing provider, or an adapter of your own.
- The [API reference](api/index.md) lists every export of the packages.
- Search in this app shows sample results. To search real places, [write a search provider](guides/extending.md#write-a-search-provider); the reference site's search and directions run on public community services that are demos ([the reference site](guides/using-the-reference-site.md) says what that means for your own site).
- [Troubleshooting](troubleshooting.md) lists the error messages the SDK throws, with the cause and the fix of each, and what to check when the map is blank.

## Status

The SDK is pre-1.0. While the version starts with `0.`, a minor release can contain a breaking change to the public API, and a patch release is not meant to. A caret range takes patch releases but not the next minor release.
