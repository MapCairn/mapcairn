---

title: Get started with the MapCairn SDK
sidebar_label: Get started
description: Install the MapCairn SDK and draw a working map with the map element in a Vite app, with every file on this page.
slug: /
---

# Get started

A cairn is a pile of stones that walkers add to, marking the way for whoever comes next.

Build a Vite app of three files that draws a map with the SDK's interface around it, with tools to draw, find your position and change the settings, and run it on your machine. The map is a `<mapcairn-map>` element: a standard custom element that your page gives properties and listens to, so it works in any framework or none, anywhere HTML and JavaScript run. A page with no build step can draw it from files copied out of the package: [A map on a server-rendered page](guides/browser-route.md) shows that route, and this page uses a bundler.

An app that used the React components of `0.2.0` follows [Migrate from 0.2.0 to the map element](guides/migrate-to-the-element.md).

The code on this page is compiled in CI against the built packages. It uses [`defineMapCairnElement`](api/map/defineMapCairnElement.md), the [`MapCairnMapElement`](api/map/MapCairnMapElement.md) type, [`createBrowserServices`](api/map/browser-services/createBrowserServices.md) and [`createMapLibreMapAdapter`](api/adapter-maplibre/createMapLibreMapAdapter.md).

## Before you start

You need Node 24 or newer, npm 11 or newer and a browser. The SDK needs `maplibre-gl` 6.21 or later, an ESM bundler that handles CSS imports (tested with Vite) and a TypeScript `moduleResolution` of `bundler`, `node16` or `nodenext`. It has no React dependency.

## Install

Make a Vite project in a new, empty folder that is not inside another project, then add the SDK:

```bash
npm create vite@latest my-map -- --template vanilla-ts
cd my-map
npm install @mapcairn/sdk maplibre-gl
```

Until `1.0.0` is released, write `@mapcairn/sdk@next` in the last line, to install the release candidate these pages describe ([Status](#status)).

The template adds starter files this app does not use. Delete everything in `src` except `main.ts`, which you replace in the next step.

`@mapcairn/sdk` is the one package most apps need. The map element's definition comes from its root, and the MapLibre adapter that draws the map comes from `@mapcairn/sdk/adapter-maplibre`. An adapter connects the SDK to one outside thing, here the MapLibre map engine; the SDK describes each such thing (the map, search, storage) as a port, an interface, and an adapter implements it. An app that never imports the subpath carries no map engine. `maplibre-gl` is a required peer, so a strict package manager wants it listed.

## Write the three files

Replace the template's `index.html` and `src/main.ts` with these, and add `src/page.css`.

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

`src/main.ts`:

```ts check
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

The attributes set the starting view and name the tools to add: here drawing, Locate me and Settings. The element draws zoom buttons, a compass, the map credits and a scale without being asked, and draws nothing else until you name it in `tools`. It waits for `services` before it draws, so set it after the element exists. [Embed a map](guides/embed-a-map.md) explains the rest of the file.

## Add the font (optional)

The SDK's design uses IBM Plex Sans Variable. Without it the interface uses your system's font through the fallback stack, and that is a fine place to start. The SDK's `tokens.css` already declares a fallback face matched to Plex's metrics, so loading the font later moves the layout very little. To load Plex, import the SDK's font stylesheet in `src/main.ts`. It comes with the SDK, so there is nothing more to install:

```ts check
import "@mapcairn/sdk/styles.css";
import "@mapcairn/sdk/fonts.css";
```

It declares the Latin and Latin Extended subsets at weights 400 to 600, which the design uses, and the browser fetches only the files a page's text needs. Vite copies the two font files into your build with the rest of your assets and rewrites the stylesheet to point at them. The files are IBM's, under the SIL Open Font License 1.1; the license text is in the package. If you serve the page with a strict Content Security Policy, the files must come from your own origin (`font-src 'self'`) or from an origin your `font-src` allows; [Embed a map](guides/embed-a-map.md) has a policy to start from. [Theme the interface](tasks/theme-the-interface.md) covers the rest of the theme.

## Run it

```bash
npm run dev
```

Open the address Vite prints. You should see a map of Cape Town on the light basemap, Bright, or on the dark one, Fiord, on a device set to dark, with Draw, Locate me and Settings buttons, zoom buttons, a compass, a scale and a credits button. You can drag and zoom the map, and use the arrow keys when it has focus. The services come from the browser: Locate me asks for the device's position, a choice in Settings is there on the next visit, and the view is kept in the page's address. There is no search box, because the SDK brings no search service: whose server a person's words go to is your decision, and the box appears when you pass a provider and name the `search` tool. The only requests the page makes are for the basemap, from `https://tiles.openfreemap.org`.

The credits button opens the map credits that the basemap's providers ask for, so they stay on the map when you publish it.

If the map stays blank, check that `src/page.css` is imported and that no other style sets the height of `#root`. [Troubleshooting](troubleshooting.md) lists the messages, including the one for a browser with no WebGL 2 context, and the fix for each.

## Where to go next

- Each task has a page that builds on this app: [choose a basemap](tasks/choose-a-basemap.md), [add a data layer](tasks/add-a-layer.md), [draw and edit shapes](tasks/draw-shapes.md), [theme the interface](tasks/theme-the-interface.md), [switch between light and dark](tasks/follow-the-system-theme.md), [translate the interface](guides/translate-the-sdk.md) and [host the map on a server-rendered page](tasks/host-on-a-server-rendered-page.md).
- [Embed a map](guides/embed-a-map.md) says what each part of `main.ts` does, how another bundler serves the worker file and which Content Security Policy to start from.
- [Extending MapCairn](guides/extending.md) lists what an app provides around the SDK and how to add a basemap, a data layer, a search or routing provider, or an adapter of your own.
- The [API reference](api/index.md) lists every export of the packages.
- [Use the docs from your coding agent](guides/use-the-docs-from-a-coding-agent.md) connects an agent to these pages, so it can search them as it writes your code.
- To search places, [write a search provider](guides/extending.md#write-a-search-provider); the reference site's search and directions run on public community services that are demos ([the reference site](guides/using-the-reference-site.md) says what that means for your own site).
- [Troubleshooting](troubleshooting.md) lists the error messages the SDK throws, with the cause and the fix of each, and what to check when the map is blank.

## Status

These pages describe `1.0.0`, which is out as a release candidate. Until it is released, add `@next` to every `@mapcairn` package name when you install, because the plain name still installs `0.8.0`, where some names differ. From `1.0.0` a `1.x` release only adds to the public API, apart from the parts marked `@beta`: [The public API](guides/public-api.md) says what is covered.
