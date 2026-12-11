---

title: Host the map on a server-rendered page
sidebar_label: Host on a server-rendered page
description: Render the page on the server with the map element and a placeholder inside it, then draw the map in the browser.
---

# Host the map on a server-rendered page

Put the map on a page that a server renders, whether with a framework or your own template code: the server sends the `<mapcairn-map>` tag with a placeholder inside it and runs no browser-only code, and the browser draws the map over the placeholder once your script has given the element its services.

The code uses [`chromeSkeletonHtml`](../api/map/chromeSkeletonHtml.md), [`chromeSkeletonCopy`](../api/map/chromeSkeletonCopy-function.md), [`defineMapCairnElement`](../api/map/defineMapCairnElement.md) and the [`MapCairnMapElement`](../api/map/MapCairnMapElement.md) type. This page describes the element, which is in `0.3.0`.

## What runs where

The SDK server-renders a stand-in for the map's controls, but not the map. The map engine needs a canvas and the browser's graphics, and the map depends on the person's stored settings and device preferences, which a server cannot know.

- The packages import on a server without a browser. The root of `@mapcairn/sdk` carries no map engine, and the MapLibre adapter loads `maplibre-gl` only when a map draws, so importing the adapter in server code starts no engine. On a server, `defineMapCairnElement()` does nothing.
- `chromeSkeletonHtml` returns the stand-in for the map's controls as a string of HTML: the search box, the buttons and the credits button, in the places the live controls use, so nothing moves when the map takes over. Every word you give it is escaped, so it adds no markup of its own to what you pass. That guarantee holds only for the string the function returns: do not join your own text to it before you write it into the page, because that text is not escaped. It is decorative, so it is hidden from assistive technology and cannot take focus, and it sets no `style` attribute and no script, so a strict Content Security Policy accepts it. It is a plain function: it needs no browser, and a server calls it as it calls any other.
- The element draws nothing until its `services` property is set, and leaves what is inside it alone until then, so the server's markup is the first paint and does not wait for the engine. Once `services` is set, the element replaces what is inside it with its own markup, which draws nothing until a part of the interface has loaded, so for a moment, longer on a slow connection, the element shows only its background colour. The placeholder is not on screen during that moment.
- The skeleton draws the controls of the tools you give it in its `tools` option: the same list as the element's `tools` attribute (`search` for the search box, `layers`, `directions`, `draw` and `settings` for the bar, `locate` for Locate me and `commands` for the Commands button), so each button is where the live one will be. With no list it draws none of the tools, as the element does. It cannot tell which services you will give the element, so give both the same list.

## Render the placeholder inside the element

On the server, build the page as a string and put the skeleton inside the tag. Set `lang` and `dir` for the language you serve, link the SDK's stylesheet, and give the element the attributes that start the map. The element's attributes are the same as in Get started:

```ts check
import {
  chromeSkeletonCopy,
  chromeSkeletonHtml,
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  type MapTool,
} from "@mapcairn/sdk";

/** The tools the map offers, for the skeleton and for the element's `tools` attribute alike. */
const TOOLS: readonly MapTool[] = ["search", "layers", "locate", "settings"];

/** The whole page for a request: the tag with its placeholder, inside the shell. */
export function renderPage(): string {
  const messages = createMessageCatalogue(
    "en-GB",
    EN_GB_CATALOGUE,
    EN_GB_CATALOGUE,
  );
  // The function escapes every word it writes, so the markup is its own.
  const skeleton = chromeSkeletonHtml({
    copy: chromeSkeletonCopy(messages),
    tools: TOOLS,
  });
  return `<!doctype html>
<html lang="en-GB" dir="ltr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>My map</title>
    <link rel="stylesheet" href="/assets/app.css" />
  </head>
  <body>
    <mapcairn-map latitude="-33.92" longitude="18.42" zoom="11" tools="${TOOLS.join(" ")}">${skeleton}</mapcairn-map>
    <noscript><p>The map needs JavaScript.</p></noscript>
    <script type="module" src="/assets/client.js"></script>
  </body>
</html>`;
}
```

Give the element the map's height in your own stylesheet, as in Get started, and the basemap's background colour (`DEFAULT_BASEMAP_BACKGROUND`, and `DEFAULT_DARK_BASEMAP_BACKGROUND` in the dark theme), so the page does not jump or flash when the map arrives, and the moment before the interface loads is a plain map-coloured area. Build the services separately for each request on the server if they hold any state, so one visitor's never reaches another's. Your build must put `@mapcairn/sdk/styles.css` into `/assets/app.css`, and serve the engine's worker file from your own origin, as in Get started.

## Draw the map in the browser

The browser script registers the element, which upgrades the tag the server sent in place, and then gives it its services. It is the Get started entry file with the element found in the page instead of made:

```ts check
/// <reference types="vite/client" />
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

defineMapCairnElement();
const map = document.querySelector<MapCairnMapElement>("mapcairn-map");
if (!map) {
  throw new Error("The page has no map element.");
}
map.services = createFakeServices({ createMapAdapter });
```

Define the element before the page sets an object on it, because an element that is not defined yet takes an object as text.

## In a React app

React 19 sets properties on a custom element and listens to its events, so the element needs no wrapper. Call `defineMapCairnElement()` before the first render, because React sets an object as a property only on an element that is already defined, and render the element only in the browser, after hydration, because it draws from stored settings and device preferences the server cannot know. To keep the placeholder on screen until the map region is there, so the page never shows the background alone, render the placeholder beside the element and remove it once the element holds its map. The element sends no event for that, so the reference site watches the element for the region with a `MutationObserver`; [`startMapPage.ts`](https://github.com/MapCairn/mapcairn/blob/main/packages/web/src/host/startMapPage.ts) is the code that hands the placeholder's place over, and [`elementDrawn.ts`](https://github.com/MapCairn/mapcairn/blob/main/packages/web/src/app/elementDrawn.ts) is the watcher.

## Things to check

- **Language and direction.** Set `<html lang>` and `<html dir>` on the server for the language you serve, and keep them in step on the client. The element sets `lang` on its own element from the language it speaks, and `dir` too unless you set `dir` on it yourself. [Translate the interface](translate-the-interface.md) covers the rest.
- **Theme.** The server cannot know the person's choice, so a page can flash the other theme before the browser applies it. Set `data-theme` before the first paint with a small script in the head. [Content Security Policy](../guides/content-security-policy.md) says how a strict policy allows that script, and why a server that streams needs a nonce for the scripts it adds.
- **Content Security Policy.** The adapter's worker needs `worker-src`, and the basemap needs `connect-src` and `img-src` for its origin. The same guide has a policy to start from.
- **No map on the server.** Search engines and readers that do not run script see the placeholder only, so put the page's own text, such as what the map shows and where, in the server-rendered HTML around it.

## What is not covered

Rendering the map itself on the server, or producing a map image where no one is looking at the map, is not offered; the [capability matrix](../guides/capability-matrix.md) lists it as missing. A page that has no bundler can serve the files of `@mapcairn/sdk/browser` instead, which draw with defaults of their own: [A map on a server-rendered page](../guides/browser-route.md).

## When it goes wrong

- **The map cannot start.** A device with no WebGL 2, or a map whose interface could not load, is said in the map's place, in a region named as the map is. A map whose engine could not start or stopped shows the `engineNotice` you gave it, and none if you gave none. Either way the element sends a `mapcairn-error` event. [Troubleshooting](../troubleshooting.md#the-map-does-not-start) lists each message and fix.
- **The page's script never runs.** The server's placeholder stays, and it does nothing. Put a `<noscript>` note beside it that says the map needs script.
- **Nothing draws and there is no error.** The element waits for `services`. Check the script ran, and that it set `services` on the element in the page and not on a copy.
- **The placeholder and the map differ in layout.** Give `chromeSkeletonHtml` the same `tools` list as the element, as above.

## Related

- [Content Security Policy](../guides/content-security-policy.md) has the policy and the nonce a streaming server needs.
- [Troubleshooting](../troubleshooting.md) covers a blank map and the engine's messages.
- [Translate the interface](translate-the-interface.md) sets the language and direction the server renders.
