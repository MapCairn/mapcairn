---

title: A map on a server-rendered page
sidebar_label: Server-rendered page
description: Serve the files of @mapcairn/sdk/browser from your own site and draw a map with mountMap or the mapcairn-map element, with no build step.
---

# A map on a server-rendered page

Put a map with the SDK's interface on a page that has no build step: a plain HTML page, or a page your server renders. The page links a stylesheet and a module script, then calls `mountMap(element)` or writes a `<mapcairn-map>` tag. The files come from the `@mapcairn/sdk` package, at `@mapcairn/sdk/browser`.

An app that builds its own bundle registers the element with `defineMapCairnElement` from `@mapcairn/sdk` instead, and gives it the whole of `Services` ([Embed a map](embed-a-map.md); the [map package's README](https://github.com/MapCairn/mapcairn/tree/main/packages/map#the-map-element) lists its attributes, properties and events). A page uses one of the two definitions: `defineMapCairnElement` of `@mapcairn/sdk` (or `@mapcairn/map`) and the one of `@mapcairn/sdk/browser` cannot both register the same element name, and registering it through both throws a `MapCairnError` that names them. To keep an interface of your own and use only the map, read [Build a map without React](without-react.md).

## What you get

With no option, you get a map of the world on the built-in Bright basemap (Fiord in the dark theme), following the device's colour scheme, with zoom, a compass, the credits and the scale. You can add these tools, and your own basemaps, layers and languages: search, layers, directions, drawing and measuring, Locate me and settings.

Search, directions, Locate me and feed layers need a provider that your page writes: these files hold none. An app with a build step gets the browser's own location, feeds, saved settings and shared links from `createBrowserServices` ([Embed a map](embed-a-map.md)). The reference site's search and routing adapters are not part of the SDK.

Settings and the view are kept in the page's memory. The map stores nothing on the device and never changes the page's address, so a reload starts again.

## Get the files

Install the package in a folder on the machine where you prepare your site:

```bash
npm install @mapcairn/sdk
```

The page serves `browser.css`, `browser.js` and every `browser-*.js` file in `node_modules/@mapcairn/sdk/dist`, all from one folder on the page's own origin:

```bash
mkdir -p wwwroot/mapcairn
cp node_modules/@mapcairn/sdk/dist/browser.css node_modules/@mapcairn/sdk/dist/browser.js node_modules/@mapcairn/sdk/dist/browser-*.js wwwroot/mapcairn/
```

- Copy all of them. The modules load each other, and the map's engine is loaded from the same folder when the first map is drawn.
- Some names hold a hash and change between versions, so empty the folder and copy again when you upgrade. Do not cache `browser.js`, `browser-element.js` or `browser.css` for longer than you can wait for an upgrade to arrive: their names stay the same.
- Serve the `.js` files with a JavaScript media type. A browser refuses a module script with any other.
- Serve the files as they are, without minifying or joining them again.
- `THIRD-PARTY-NOTICES.md`, at the root of the package, holds the licences of the third-party code in these files. Keep it with what you distribute. Serving the files to people's browsers distributes the SDK, so read [what the licence means for your project](licence.md).

The files are ES modules. There is no classic script, so load them with `<script type="module">`.

[`examples/browser`](https://github.com/MapCairn/mapcairn/tree/main/examples/browser) is a whole page, and its `copyFiles.mjs` does the copy. From ASP.NET Core, [Use the map from Blazor](blazor.md) serves the same files from `wwwroot`.

A page that has a bundler but no React can import `@mapcairn/sdk/browser` instead of copying, with the stylesheet `@mapcairn/sdk/browser/styles.css`, or `@mapcairn/sdk/browser/element` for the tag alone. Vite needs no setting for it. With webpack and no CSS loader, link the stylesheet from the page.

### The packages that install beside them

`npm install @mapcairn/sdk` also installs the other MapCairn packages, and `maplibre-gl`, which is a peer of the SDK. The peer installs but is never loaded by your page: it loads only the files you copied, and you serve nothing else from `node_modules`.

In a folder used for nothing else, `npm install @mapcairn/sdk --omit=peer` leaves the peer out. Do not use the flag in an existing project: it removes every package's peers, not only this one, and the next plain `npm install` puts them back.

The flag does not skip npm's version check. In a project that already depends on a `maplibre-gl` outside the SDK's peer range, `npm install @mapcairn/sdk` stops with `ERESOLVE`, with or without `--omit=peer`. Install into a separate folder, and copy the files from there.

## Draw the map

With a tag, the page needs no script of its own:

```html
<link rel="stylesheet" href="/mapcairn/browser.css" />
<link rel="stylesheet" href="/map-page.css" />
<script type="module" src="/mapcairn/browser-element.js"></script>
<mapcairn-map></mapcairn-map>
```

Or call `mountMap` from a script file of your own. A strict Content Security Policy blocks an inline script, so keep the call in a file:

```html
<link rel="stylesheet" href="/mapcairn/browser.css" />
<link rel="stylesheet" href="/map-page.css" />
<div id="map"></div>
<script type="module" src="/map-page.js"></script>
```

```js
// map-page.js
import { mountMap } from "/mapcairn/browser.js";

const map = mountMap(document.getElementById("map"), {
  view: { center: { lat: -33.92, lng: 18.42 }, zoom: 11, bearing: 0 },
  tools: ["draw", "settings"],
});
```

Your server renders only the empty element (or the tag), and the browser draws the map. Anything you put inside the element, such as a sentence for a reader without script, is replaced when the map is drawn. `mountMap` needs a browser: importing the module on a server does nothing, and calling `mountMap` there throws a `MapCairnError`.

### Give it a height

The element needs a height in CSS, or nothing shows. `mountMap` logs a warning when the element has none. The stylesheet makes the element a block once a map is drawn in it, under any tag name (`defineMapCairnElement("site-map")` needs no `display` rule), and the height is still yours to set:

```css
#map,
mapcairn-map {
  height: 100vh;
}
```

Give an embedded map room. It chooses between its narrow and wide layouts from the size of the browser window, not of its own element, so a small map on a wide page gets the wide layout.

### Name each of several maps

Give each of several maps on a page its own `label`, as an option or an attribute:

```html
<mapcairn-map label="Depots"></mapcairn-map>
<mapcairn-map label="Deliveries"></mapcairn-map>
```

The label is added to the names of the map's landmarks, such as "Map (Depots)", so a screen reader user can tell the maps apart, and it starts what the map announces. A map mounted without a label logs a warning when another map without one is already on the page.

Load one copy of the files on a page. Two copies, from two folders or two versions, have error classes of their own, so a provider written against one is misunderstood by a map from the other.

## Options, attributes and events

`mountMap(element, options)` takes `view`, `basemaps`, `basemap`, `layers`, `languages`, `language`, `theme`, `label`, `tools`, `regionId`, `mainLandmark`, `notes`, `privacyHref`, `about`, `creditsLink`, `engineNotice`, `services` and `requestInit`, all optional. `regionId` gives the map region an id, so a skip link your page drew before the map existed can point at it, and `mainLandmark` wraps the map in the page's `main` landmark, which it does not do by default because a page has one. The options `notes` (privacy, routing and the pin lookup), `privacyHref`, `about` (the About block in Help), `creditsLink` and `engineNotice` take your own words and links as plain data, each text a message key or text as written; `engineNotice` is the notice for a map whose engine could not start or stopped, with a button only if you name one, which sends the `noticeaction` event (`mapcairn-notice-action` on the element) and nothing else, because the map does not decide what a reload reloads. `on("noticeaction", listener)` and the other events listed here then include it. The element's `mapcairn-notice-action` bubbles and is composed, so any script on the page can dispatch an event of that name: a handler that reloads should treat it as a request, not as proof that a person pressed the button. A link address you give (`privacyHref`, `about`, `creditsLink`) must be an `http` or `https` address (`about.link`) or also a path on your site (the others), or the map refuses the options with an error naming the property. A link to an `http` or `https` address sends your page's `Referer` unless your page's `Referrer-Policy` says otherwise. The element has the region and landmark options as the `region-id` and `main-landmark` attributes, and a `brand` container for a mark and a name above the sheet's title, which is decoration: hidden from assistive technology and inert. `requestInit` is for a page behind a login: a function that returns headers and a credentials mode for each request the engine makes, as [Extending MapCairn](extending.md#serve-a-host-that-sits-behind-a-login) describes. It returns a handle with `ready`, `getView`, `setView`, `update`, `on` and `destroy`. The events are `viewchange`, `click`, `featuretap`, `error` and `noticeaction`. The [package README](https://github.com/MapCairn/mapcairn/blob/main/packages/sdk/README.md#a-page-with-no-react) describes the element's attributes, properties and events, and its TypeScript and JSX types.

The element takes every one of these options as a property, except `requestInit`, which only `mountMap` takes. `basemap`, `theme`, `label`, `language` and `tools` are properties that reflect to their attributes: reading one reads the attribute, and writing one writes it, so a framework that sets properties (React 19) and a page that writes attributes get the same map, and `undefined` removes the attribute. Reading `basemap`, `theme`, `language` or `tools` returns what the page set, not what a person chose in Layers or Settings, unlike `view`, which follows the map. `tools` reads as an array and is set from an array or from the same space-separated text as the attribute. The view is the `view` property, and `latitude`, `longitude`, `zoom` and `bearing` are attributes only. The element sends `mapcairn-ready` once for each map, when that map's `ready` resolves: it bubbles, is composed, has no `detail`, and is sent again for each map the element draws after that, such as after a change that draws it again or after the element was removed and added again later (a move within one task sends nothing). A map whose first start failed sends `mapcairn-error` and no `mapcairn-ready`, and a map that recovers later does not send it. It is in `MapCairnMapEventMap`, so `addEventListener("mapcairn-ready", ...)` is typed. The element offers no promise for this, because each redraw makes a new handle.

The element has two definitions, `defineMapCairnElement` of `@mapcairn/sdk/browser` and the one of `@mapcairn/map`, and a page uses one of the two. They differ on purpose in three things: `services` is only your providers here and the whole of `Services` in `@mapcairn/map`, this element draws at once where that one waits for `services`, and this element writes `data-theme` on itself where that one leaves it to the theme source in its `services`. Everything else is shared, including `lang` and `dir`, and removing the `theme` attribute returns the map to `system` in both. Neither adds `mapcairn-map` to `HTMLElementTagNameMap`: [Embed a map](embed-a-map.md#typed-use-in-a-framework) shows the declaration.

The TypeScript names are the ones `@mapcairn/map` uses: `MapCairnOptions` for the options, `MapHandleEvents` for the events of the handle, `MapCairnProviders` for `services` (here only your providers: `search`, `suggestions`, `location`, `routing`, `layerSource` and `selection`), and `defineMapCairnElement` to register the element. They were `MountMapOptions`, `MapEvents`, `MountServices` and `defineMapElement` before.

A mistake in a call, such as a tool name that is not one, throws a `MapCairnError` whose message says what to change. The element sends it as a `mapcairn-error` event and logs it once.

- **Tools.** `tools` names any of `"search"`, `"layers"`, `"directions"`, `"draw"`, `"locate"`, `"settings"` and `"commands"`; the attribute separates them with spaces. `"draw"` also measures, and `"commands"` adds the Commands button, in the search pill when `"search"` is also named (and in the bar when it is not, or where the map is too narrow for the pill to keep its placeholder), and its keyboard shortcut, which open the command palette. The map also warns once when `layers` is given without `"layers"`, or `languages`, `privacyHref`, `notes.privacy` or `about` without `"settings"`. A tool whose provider is missing is left out, with a warning that names the fix. One panel or tool is open at a time: a sheet opened while drawing keeps the shape, and closing it goes back to the tool. Escape closes what is open; while drawing, it first drops the shape being drawn.
- **Pin.** With `"layers"`, a person can drop a pin with the button there, the P key, a long press or a right-click, and remove it with Clear pin. The pin has a card with its coordinates and a Clear pin button, and an address lookup when the page gave `services.search` (the lookup sends the pin's position, rounded to about 11 metres, to that provider, only when the person presses Look up address). The map has no clipboard of its own, so it offers no Copy.
- Save image, also in Layers, saves a PNG of the map. With `"draw"` too, it includes the shapes drawn. It names the credits the map lists, as words: the basemap's, MapLibre's, those of the layers that are on and, while a route or area is drawn, your routing provider's. A credit that is listed once on screen is named once.
- **Drawing.** `"draw"` needs no provider. A person draws lines, areas, circles and points, and reads the length or area as they draw, and its Shapes button lists them with downloads as GeoJSON, CSV and WKT; without `"layers"` that sheet holds the shapes only. The shapes are kept in the page's memory, so a reload drops them, and so does a change that draws the map again, such as a new `tools` or `label`. There is no import from a file and no link with the shapes in it.
- **Directions.** `"directions"` needs `services.routing`, which finds routes and travel-time areas ([Add a routing provider](extending.md#add-a-routing-provider)). With `services.search` too, the panel can add a stop by searching for a place. Give the credits your routing service asks for as `credits` on the provider, and the map lists them while a route or area is drawn, and a saved image names them too.
- **Providers.** `services` takes `search`, `suggestions`, `location`, `routing`, `layerSource` and `selection`. A provider throws and reads the SDK's error classes, so import them from the same file as the map: `import { SearchError, LocationError, RoutingError, LayerError, PortAbortError, MapEngineError, ServiceError, failureKindForStatus } from "/mapcairn/browser.js";`. A search, routing or layer error is a `ServiceError` with a request failure kind: throw `network` when no answer came and `failureKindForStatus(response.status)` for an error status, as [Errors and cancellation](extending.md#errors-and-cancellation) says. [Write a search provider](extending.md#write-a-search-provider) says what each of its methods returns. Allow the provider's origin in `connect-src`. `selection` is the store behind a feature card's Select toggle, made with `createMemoryFeatureSelection()`, which the module exports; without it the map offers no selection ([Let people select features](extending.md#let-people-select-features)).
- **Layers.** `layers` is a list of [layer definitions](layer-definitions.md), or a function that loads them. They are listed in Layers, so name `"layers"` in `tools`. A feed, query or heatmap layer, and a tile layer with `identify`, needs `services.layerSource`. A tap on a feature, or on the map where a tile layer with `identify` is on, opens what it finds in Layers, the I key does the same at the centre of the map, and Escape ends a lookup that is still waiting.
- **Languages.** Each entry of `languages` has a `tag`, a `label`, `messages` by [message key](translate-the-sdk.md) and, if you need it, a `direction`. A key you leave out reads in English, and a key this version does not have is ignored with a warning. A layer's own text is shown as written. The module does not export the English messages: [A checked starting template](translate-the-sdk.md#a-checked-starting-template) says where a page with no build reads them.
- **Basemaps.** With `"layers"`, a person can choose any built-in basemap, and they come from more than one provider ([`ATTRIBUTIONS.md`](https://github.com/MapCairn/mapcairn/blob/main/ATTRIBUTIONS.md)). Pass `basemaps` to offer only your own [definitions](extending.md#add-a-basemap); the first is then the default in both themes. A basemap that cannot be loaded, or whose provider is down, is said in a message over the map. The map keeps drawing the basemap it had, or the default when it could not start (`ready` still rejects and the `error` event still fires for that first failed start), and the picker shows the failed basemap until the person uses the message's Use previous basemap button or dismisses it. A failed basemap is never saved or written to the link. When a basemap's provider is down, the picker disables it for five minutes, or until it draws again. A later `update({ basemap })` from the page replaces the message, because it is a new request.

## What the map contacts

The map contacts the origins that its basemap and layer definitions name, and those a basemap's style names for its sprites, glyphs and tiles. A layer's are contacted once it is turned on. Your providers contact whatever you wrote them to call. The default Bright and Fiord basemaps come from `tiles.openfreemap.org`, so a visitor's browser contacts it as soon as the map draws. The other built-in basemaps use that host, `tile.openstreetmap.org` or `tiles.versatiles.org`, and are contacted only when chosen. The reference site's privacy policy does not cover your page: say in your own what your visitors' browsers contact, and read each provider's terms.

## Content Security Policy and the worker

The map runs under a strict policy with no inline script or style. [The browser route](content-security-policy.md#the-browser-route) has the policy, directive by directive.

The map's engine runs in a worker that starts from a `blob:` URL made by your own page. There is no worker file to serve and no option to set one, and the policy needs `blob:` in `worker-src`. An older Safari (before 15.5) does not read `worker-src`, so a page that wants a map there adds `child-src blob:`; that is outside the [support promise](supported-versions.md#the-promise-for-1x). A page that enforces Trusted Types (`require-trusted-types-for 'script'`) cannot run the worker.

## Fonts and colours

The map's files hold no IBM Plex Sans, so the page loads none unless you add it. The stylesheet asks for `"IBM Plex Sans Variable"` and falls back to a metric-matched local face, then the system's. The font ships in `@mapcairn/theme`, which `@mapcairn/sdk` installs: copy its `fonts.css` and its `fonts` folder (two `.woff2` files and the licence text) into the folder that holds `browser.css`, and link the stylesheet after it. Install `@mapcairn/theme` yourself, at the version of `@mapcairn/sdk`, so the files are at `node_modules/@mapcairn/theme` whichever package manager you use (pnpm keeps a dependency of a dependency out of reach):

```bash
npm install @mapcairn/theme
cp node_modules/@mapcairn/theme/fonts.css public/mapcairn/
cp -r node_modules/@mapcairn/theme/fonts public/mapcairn/
```

```html
<link rel="stylesheet" href="./mapcairn/browser.css" />
<link rel="stylesheet" href="./mapcairn/fonts.css" />
```

The files are IBM's, unchanged, under the SIL Open Font Licence 1.1. `fonts.css` declares the Latin and Latin Extended subsets at weights 400 to 600, and the browser fetches only the files the page's text needs. A font from another origin needs that origin in `font-src`, and a stylesheet from one needs it in `style-src`.

For your own colours or another typeface, see the [theming guide](theming.md#with-no-build-step), which has a Node script for a page with no build step, and [Theme a mounted map](extending.md#theme-a-mounted-map).

## Your page's own styles

The map's elements are part of your page, so your stylesheet can reach them. `browser.css` resets rules that name elements, such as `button`, `svg` or `*`, for everything inside the map. These still reach it:

- attribute selectors, such as `[type="button"]`;
- any rule of equal or higher specificity that loads later, such as `.page button`;
- a rule on the map's element by its id;
- inherited properties on the map's element that the interface does not set itself, such as `text-transform`, `letter-spacing` and `text-align`.

The element's `display: block` comes from rules with no specificity: one for the default `mapcairn-map`, which acts from the first paint, and one for any element that carries the marker the map writes when it draws (`defineMapCairnElement("site-map")` needs no `display` rule, but is inline until the map draws, so give a layout-sensitive page a `display` rule of its own for that name). A rule of yours for `display` on it wins, and the `hidden` attribute hides it, which is new for `mapcairn-map` in `browser.css`. `browser.css` has no cascade layer, so the layer name `mapcairn` that `@mapcairn/map/styles.css` promises does not apply to it.

Check the buttons and the focus outline in a browser after you add the map to an existing page.

## Known limit: right-to-left pages

The map sets `lang` and `dir` on its element from the language it speaks, unless you set `dir` on that element yourself, and its layout follows. Some behaviour takes the direction from `dir` on `<html>` only, such as the arrow keys of the sliders and of the rows of choices in Settings. When the map reads right to left, set `dir="rtl"` on `<html>` too.

## Removing a map

Call `destroy()` on the handle, or remove the element from the page. The map and what it added to its element go, and calling `destroy()` again does nothing. In Chromium and WebKit, the engine's worker is ended when the last map is destroyed. A few listeners on `window` and `document` that load once stay, and a second pair of maps added none. The engine's code stays loaded.

Moving a `<mapcairn-map>` within the page keeps its map.

## Serving from a CDN or another origin

The files find each other by relative address and make the worker themselves, so nothing in them names the folder they are served from. Serving them from your own origin is the route that is checked: no check loads them from a CDN or any other origin. If you try it, the other origin must send `Access-Control-Allow-Origin`, because a browser loads a module script from another origin with CORS; your policy must list it in `script-src` and `style-src`; and its operator sees your visitors' requests.

## What was checked

The release's consumer check packs the SDK, installs it, serves `examples/browser` from a plain static server under the policy above and draws the map in Chromium and WebKit, and in Firefox where it is installed. Firefox is not a [supported browser](supported-versions.md). It also imports `@mapcairn/sdk/browser` in an app that it builds, and draws it from a Vite development server, a Vite build and a webpack build. No server framework was run. The element is a standard custom element, and CI draws a plain HTML page and a plain Vite app in a browser, and builds and tests a Vite app that draws it from React 19.
