---

title: Embed a map
sidebar_label: Embed a map
description: What each part of the Get started app does, what a strict Content Security Policy needs, and how another bundler serves the worker file.
---

# Embed a map

What each part of the app from [Get started](../get-started.md) is for, and what to change to make it your own. The files are on that page and are not repeated here. The map element is in releases after `0.2.0`, not in `0.2.0` or any earlier release.

## What each part does

- `defineMapCairnElement()` registers the `<mapcairn-map>` element. Importing the SDK registers nothing, so the page decides when. It does nothing on a server.
- `createFakeServices()` gives in-memory services: search, storage, the clipboard and the rest, with the map adapter passed in. Search shows sample results until you add a search adapter. Where the app builds the services is the composition root. The element needs the whole of `Services`, as a plain object, and draws nothing until `map.services` is set.
- `createMapLibreMapAdapter` draws the map with MapLibre GL JS. An adapter is the code that fills one port, an interface the SDK defines for something outside it. This one needs the address of the engine's worker file, which a Vite app gets from the `?worker&url` import.
- The attributes `latitude`, `longitude` and `zoom` set the starting view, and `tools` lists the tools to add: any of `search`, `map-options`, `measure`, `directions`, `draw`, `locate` and `settings`, separated by spaces. Zoom, the compass, the credits and the scale are always there. `directions` needs `services.routing` and is left out, with a warning, without it.
- The element lays out everything over the map itself: the search box at the top, the buttons at the end, the sheet that opens for Map options and Settings, and the credits.
- The element has no `main` landmark by default, because a page has one. If your page has none, add the `main-landmark` attribute, and give each of several maps its own `label`.
- The basemap follows the theme: with no `basemap` attribute the element draws the built-in catalogue's Bright in the light theme and Fiord in the dark theme, so the map and its placeholder colour agree in both. To show one basemap in every theme, set the `basemap` attribute to its id; an id the catalogue does not hold is a `mapcairn-error`. Both default basemaps are served by a public tile provider (OpenFreeMap), so choose the basemap whose terms and privacy you accept.

## Types for Vite

The first line of `main.ts`, `/// <reference types="vite/client" />`, gives TypeScript the types of the `?worker&url` import and of a plain CSS import. The `vanilla-ts` template already gives TypeScript the `vite/client` types, so the line only matters when your project does not. Without the types, `tsc --noEmit` reports TS2307 for the worker import and TS2882 for `import "./page.css"` when `noUncheckedSideEffectImports` is on.

## Listen to the map

The element sends events that bubble, each a `CustomEvent` with what happened in `detail`: `mapcairn-view-change` (the view the map stopped on), `mapcairn-click`, `mapcairn-feature-tap` and `mapcairn-error`, and, when you give an `engineNotice` with a button, `mapcairn-notice-action`. A mistake in what you gave the element, such as a tool name that is not one, is a `mapcairn-error` with a `MountMapError` that says what to change.

```ts check
import type { MapCairnMapElement } from "@mapcairn/sdk";

export function logView(map: MapCairnMapElement): void {
  map.addEventListener("mapcairn-view-change", (event) => {
    console.log(event.detail.zoom);
  });
  map.addEventListener("mapcairn-error", (event) => {
    console.warn(event.detail.message);
  });
}
```

Once the map has drawn, `map.map` is its handle, with `setView`, `update`, `chooseBasemap`, `showMeasurement`, `showResult` and `setLayerEnabled`. It is `undefined` before the map draws and after it is removed.

## Another bundler

Serve `maplibre-gl/dist/maplibre-gl-worker.mjs` as a same-origin file and resolve `loadWorkerUrl` to its address. The adapter makes no request until a map draws, and then asks only for what the basemap names.

## Under a strict Content Security Policy

The Get started app needs only the default basemaps' origin, `https://tiles.openfreemap.org`, in `connect-src` and `img-src`, with the worker served from the page's own origin. A line to start from:

```text
default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: https://tiles.openfreemap.org; font-src 'self'; connect-src 'self' https://tiles.openfreemap.org; worker-src 'self' blob:
```

[Content Security Policy](content-security-policy.md) says what each directive is for, including when `worker-src` needs `blob:`.

## Next

- [A map on a plain or server-rendered page](browser-route.md) draws the same element from files copied out of the package, with no build step and no bundler.
- [Build a map without React](without-react.md) uses only `@mapcairn/core` and the MapLibre adapter, with an interface of your own.
- [Extending MapCairn](extending.md) lists what an app provides around the SDK and how to add a basemap, a data layer, a search or routing provider, or an adapter of your own.
- [`examples/embed`](https://github.com/MapCairn/mapcairn/blob/main/examples/embed/README.md) is a larger app on the fakes: two themed maps drawn with the `<mapcairn-map>` element, with layers, a search provider and a WebMCP tool of its own.
