---

title: Extending MapCairn
sidebar_label: Extend the SDK
description: What an app around the SDK provides, and how to add a basemap, a data layer, a search provider, a routing provider or an adapter of your own.
---

# Extending MapCairn

What an app of your own provides around the SDK, and how to theme the interface and add a basemap, a data layer (the kinds are on [Layer definitions](layer-definitions.md)), layers supplied at runtime, a search provider, a routing provider or an adapter. The first working map is in [Get started](../get-started.md).

Related guides: [Content Security Policy](content-security-policy.md) for the policy a host page needs, [Serving MapCairn from IIS](serving-from-iis.md) for a server-rendered page, [Translate the SDK](translate-the-sdk.md) for other languages, and [Add to the reference site](add-to-the-reference-site.md) for changing the reference site in this repository. The architecture is in [ARCHITECTURE.md](https://github.com/MapCairn/mapcairn/blob/main/ARCHITECTURE.md) and the design rules are in [DESIGN.md](https://github.com/MapCairn/mapcairn/blob/main/DESIGN.md).

## Embed the SDK in an app of your own

An app of your own installs `@mapcairn/sdk`, the one package that holds the whole SDK: it re-exports `@mapcairn/core`, `@mapcairn/map` and `@mapcairn/theme` from its root, the MapLibre adapter at `@mapcairn/sdk/adapter-maplibre`, and has one stylesheet (`import "@mapcairn/sdk/styles.css"`). The individual packages are the advanced option, for a host that wants fewer dependencies or only one piece, such as `@mapcairn/core` for the ports and the pure logic with no React.

The interface is one element, `<mapcairn-map>`. `defineMapCairnElement()` registers it, and the app sets `services` on it, a plain object that holds the whole of `Services`. Its attributes, properties and events are in [the map package's README](https://github.com/MapCairn/mapcairn/tree/main/packages/map#the-map-element). It is a standard custom element, tried here with React and with plain JavaScript; no other front-end framework has been tried with it. A page uses one of two definitions of the element: `defineMapCairnElement` of `@mapcairn/sdk` (or `@mapcairn/map`) here, or the one of `@mapcairn/sdk/browser` ([the browser route](browser-route.md)); registering one element name through both throws a `MapCairnError`. An app that used the React components of `0.2.0` follows [Migrate from 0.2.0 to the map element](migrate-to-the-element.md). The ports and definitions the later sections describe, such as `BasemapDefinition`, `LayerDefinition`, `SearchProvider` and `RoutingProvider`, are the same in both.

What an app of your own provides:

| Part                                               | What it is                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The stylesheets                                    | Imported once at the top of its entry file: `import "@mapcairn/sdk/styles.css";`, or with the individual packages `import "@mapcairn/theme/tokens.css";` then `import "@mapcairn/map/styles.css";`. No bundler plugin is needed: any bundler that handles a CSS import works, or the files can be linked from the page. A published package holds `dist`, plus `tokens.json` in the theme package. The custom property names in `tokens.css` are generated and are not public API, so a plain stylesheet does not name them; to give the SDK your own colours, see [Theme the SDK with your own colours](#theme-the-sdk-with-your-own-colours) (and [How the CSS ships](https://github.com/MapCairn/mapcairn/blob/main/DESIGN.md#how-the-css-ships)).                                                                                                                                                                                                                                                                                                                                              |
| Its reset styles in a cascade layer declared first | The primitives' styles sit in a layer of their own, so an unlayered rule in your app (an element rule such as `button { background: transparent; border: 0; padding: 0 }`, or `:focus-visible { outline: none }`) beats them whatever its specificity or position. The layer is named `mapcairn`, and the name is stable through `1.x`. Order your reset layer before it by name, for example `@layer reset, base, mapcairn;` at the top of your entry stylesheet, and import `@mapcairn/map/styles.css` after it. The same layer holds the rule that makes the map's element a block under any tag name, and `hidden` still hides the element. A rule of yours for `display` on that element wins when it is in no layer or in a layer ordered after `mapcairn`; one in a layer ordered before `mapcairn` (such as `base` in `@layer reset, base, mapcairn;`) loses to the layer's `display: block`, so put it outside the layers or after `mapcairn`. This is a known trade-off (see [Overriding a primitive](https://github.com/MapCairn/mapcairn/blob/main/DESIGN.md#overriding-a-primitive)). |
| Its own base styles                                | The SDK ships no base stylesheet, so a page sets a height on `html`, `body` and the root element, removes the body margin (the browser's 8px margin shows otherwise) and, if it wants the theme's font, text colour and background colour, sets them itself. Reading them from `tokens` in `@mapcairn/theme` and setting them from JavaScript runs only in the browser, so a server-rendered page shows the browser's default font and colours until then. The SDK ships no base stylesheet and no alias properties for theming, and adds one only for a named adopter that needs it. What a host can restyle is in [Theme the SDK with your own colours](#theme-the-sdk-with-your-own-colours).                                                                                                                                                                                                                                                                                                                                                                                                   |
| The font                                           | The tokens name IBM Plex Sans Variable, which `@mapcairn/sdk/fonts.css` loads ([Get started](../get-started.md#add-the-font-optional) shows how). Without it the type uses the system font through the fallback stack, whose metric-matched face `tokens.css` already declares. To use another font, load it yourself and name it with `fontFamily` in `createThemeStylesheet`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| The element                                        | `defineMapCairnElement()` once, before the page sets an object on a `<mapcairn-map>`: an element that is not defined yet takes an object as text. It brings its own live region, so nothing is wrapped around it. [Embed a map](embed-a-map.md) says what each part of a whole app does.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| The services                                       | `createBrowserServices`, from `@mapcairn/sdk/browser-services`, fills every port a browser can fill, and takes the map adapter and any service of your own, such as a search provider. Set the result as the element's `services`. For the map, `@mapcairn/adapter-maplibre` is the adapter, and `@mapcairn/sdk/adapter-maplibre` re-exports it: [Show a real map](#show-a-real-map) says how to use it. `runMapAdapterContract` from `@mapcairn/sdk/core/contracts` checks an adapter of your own against the port; it is `@beta`, like the port.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Its own wording about a provider                   | Settings shows a privacy statement and the pin card says what "Look up address" sends and to whom. Both have neutral defaults that name no provider, and a host replaces them with `notes.privacy` and `notes.pinLookup`, with `privacyHref` for the link to its policy. The Directions panel's `notes.routing` works the same way. A routing provider's `credits` need nothing from the host: the element lists them, as the routing steps below say.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

A host with more on the first screen has three more optional pieces, each a property of the element:

- `creditsLink` (`{ href, label }`, a site path or an http or https address) adds a link to the host's About page after the credits.
- `about` (`{ heading, text, link: { href, label }, homeLink?: { href, label }, links?: [{ href, label }] }`) is an About block in Help, for a host that wants to point to its source or licence; without it Help shows none. `link` opens in a new tab and must be an http or https address. `homeLink`, a host's own page about the site, opens in the same tab and may also be a path on the site (`/`). `links` is a list of further pages of your own (documentation, a blog), drawn after `homeLink` in the order given, one line each, in the same tab and with the same address rule as `homeLink`.

## Show a real map

[Get started](../get-started.md) has a whole app that draws a map, and [Embed a map](embed-a-map.md) says what each part of it does. In short, for an app that installs `@mapcairn/sdk`:

1. List `maplibre-gl` beside the umbrella. `maplibre-gl` is a required peer of the umbrella because the subpath needs it; npm installs peers itself, and strict pnpm and Yarn want them listed.
2. Import `@mapcairn/sdk/styles.css` once. It includes the engine styles, which only style a map that the element hosts.
3. Build the services with `createMapAdapter: () => createMapLibreMapAdapter({ loadWorkerUrl })`, importing the adapter from `@mapcairn/sdk/adapter-maplibre` and `createBrowserServices` from `@mapcairn/sdk/browser-services`, and set them on the element: `element.services = createBrowserServices({ createMapAdapter })` is the smallest form.
4. Resolve `loadWorkerUrl` to the engine's worker. MapLibre 6 runs a module worker and, inside a bundle, looks for it beside the wrong file, so the map stays blank without this URL. In Vite the URL is the bundler's worker import, `(await import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url")).default`, which emits a same-origin file and needs no plugin. TypeScript needs the types of that import and of a plain CSS import from `vite/client`: start the entry file with `/// <reference types="vite/client" />`, or list `vite/client` under `types` in `tsconfig.json`, or `tsc --noEmit` reports TS2307 for the worker import and TS2882 for the CSS import. With another bundler, emit that file as a static same-origin asset and return its address.
5. Choose the basemap with the element's `basemap` attribute, or offer your own with its `basemaps` property. The adapter makes no request until a map mounts, has no default basemap and no origin of its own, so the basemap the element draws decides which provider the visitor's browser contacts. With neither set, the element draws the built-in catalogue's Bright in the light theme and Fiord in the dark one, both served by OpenFreeMap.
6. Give the page a height and remove the body margin: a map in a zero-height container shows nothing.
7. A page with a Content Security Policy must allow the worker in `worker-src` (see [Content Security Policy](content-security-policy.md#worker-src)), and a worker served with a long cache lifetime needs a key in its URL when the policy changes. [Embed a map](embed-a-map.md) has a policy line to start from.

### Server and Worker builds that import the adapter

A host that renders on a server, or builds a Worker, and imports `@mapcairn/sdk/adapter-maplibre` from code that build follows may bundle the map engine into the server or Worker build. It runs nothing there, and it is large. Import the subpath only in code that runs in the browser (a client-only module or a dynamic import behind it), and keep the root `@mapcairn/sdk` for the code both sides share: the root never imports the adapter or the engine.

What a server-rendered host may import:

- Every public entry point loads in plain Node with no `window` or `document`, the adapter and `maplibre-gl` included: loading one does not touch the browser. The consumer check imports each one that way, and builds them all with Vite and webpack, in the `SDK packages` check, which runs when a package, a release script or the lockfile changes.
- The element draws in the browser only. On a server, `defineMapCairnElement()` does nothing and answers `undefined`, and `chromeSkeletonHtml` (with `chromeSkeletonCopy` for its words) returns the skeleton of the controls as a string to put in the page: the consumer check renders it in plain Node and on a Worker runtime, and the element replaces it once it has drawn. Importing the adapter on the server is allowed, but it adds the engine to the server bundle for nothing, so the advice above still holds.
- `@mapcairn/sdk/core/contracts` (`@mapcairn/core/contracts` for an app that installs the individual packages) is test code. They need the optional `vitest` peer, so import them from tests only, never from code a server or a bundle follows.
- Style sheets (`tokens.css`, `styles.css`) are imported by the client entry, or by a server build whose bundler handles CSS; Node cannot import them.

## Put two maps on one page

Each map is its own `<mapcairn-map>`, with its own interface and its own live region. The example in `examples/embed` shows two. What a page with two maps needs:

- Give each element a `label`, in the language of the page, such as `label="Pine"`. It is added to the name of every landmark the interface draws: "Map (Pine)", "Search (Pine)", "Map tools (Pine)", "Map scale (Pine)", "Drawing (Pine)" and "Map credits (Pine)". Without it two maps repeat those names, and a screen reader lists several landmarks with the same name. A page with one map leaves it out, and the names stay as they are. The pattern that joins the name and the label is the message `host.map.named`, which a language file translates. The same label starts every announcement the map makes ("Pine: 3 results"), so a screen reader user hears which map a message concerns; the pattern is the message `host.map.announcement`. An announcement from a map with no label is read as it is.
- Leave `main-landmark` off, which is the default, and put your own `main` around the maps. A page has one `main` landmark, and the element wraps its map in one only when the attribute is present.
- Give each element its own `region-id` if you set one. An id is unique in a page, and the ids the SDK generates itself are unique across maps.
- Give each map its own `services.url` and `services.settings`: two maps given the same ones write to the same link and settings.
- Controls repeat across maps, so a test finds each map's controls by role and accessible name inside that map's element. `data-testid` is an internal test hook of the SDK's own tests and may change in any release, so do not select on it.

## Theme the SDK with your own colours

`createThemeStylesheet` in `@mapcairn/theme` makes the stylesheet that gives the SDK's interface your own colours, and refuses a theme that is below WCAG 2.2 AA. It covers the 14 interface colour roles (`surface`, `surfaceRaised`, `text`, `textMuted`, `accent`, `accentTint`, `accentContrast`, `hairline`, `controlBoundary`, `danger`, `dangerTint`, `scrim`, `focusRing`, `focusRingInner`), in light and dark, and writes the backgrounds of a filled control and of a selected row (`accentFill`, `selectedRow`) from them whenever a theme sets a role they are measured against: your accent and tint in light, a stronger fill and a deeper row in your accent's hue in dark. It takes one brand colour as `accent` (the tint, the text on the accent and the focus ring are derived, and a theme where it falls below AA gets the nearest passing lightness, with `derived` listing each value), the font family (`fontFamily`, a face you supply: the SDK bundles no font) and the corner style (`shape`). A role set under `colour` is used as written and never moved; a failing one is refused with the nearest passing colour named in `failures`. `resolveAccent` is the same resolver as a pure function. It does not change the page background, the map overlay colours or the data palette. Anything else is out until a named adopter needs it: per-component styling hooks, density, moving a slot, swapping an icon and a light or dark choice for one map alone. [Theme the interface](../tasks/theme-the-interface.md) has the code: generate the stylesheet in your build, serve it from your own origin and link it after the SDK's stylesheets, with a class that you own on an element around the `<mapcairn-map>`, or on the element itself.

What to know:

- The scope is `:root`, `#id` or `.class` with an ASCII name. Anything else, including a selector list, is refused. The scope is matched as a descendant of `:root`, so a class on `<html>` itself does nothing: use the `:root` scope to theme the whole page. Two maps with different themes are two wrappers, two scopes and two calls. See "Put two maps on one page" for the rest of what two maps need.
- The custom property names the stylesheet writes are `--mapcairn-` and a token's path (`--mapcairn-colour-accent`). They are private, so write them only through `createThemeStylesheet`, but they are stable: a file generated on a `1.x` release keeps applying through `1.x`.
- The rules read `data-theme` on the scope element (`light` or `dark`) when it has one, as the element of a mounted map does, and otherwise on `<html>`, or the system's colour scheme when that is not set either. A `ThemeSource` of your own must set that attribute on one of them. On the scope element it must be `light` or `dark`, or be absent: another value, such as `auto`, matches no rule, so your colours do not apply.
- The theme is skipped in high-contrast (`prefers-contrast: more`) and forced-colours modes, which keep the SDK's own values. The rules use negated media conditions, such as `(not (prefers-contrast: more))`. A browser that does not understand one treats it as false and so skips the theme, which falls back to the SDK's own colours.
- Where the surface is translucent, the stylesheet also sets an opaque surface for browsers without `backdrop-filter` and for reduced transparency, and sets the inner focus ring to it unless you chose one. The check covers those values.
- Each colour must be hex, `rgb()`/`rgba()` or `oklch()`, and is written back as hex. `checkThemeContrast` reports the same findings without producing CSS, for a test of your own.

### Theme a mounted map

This is for `@mapcairn/sdk/browser`, the route for a page that serves the SDK's files itself. A `<mapcairn-map>` that `defineMapCairnElement` registers takes the same stylesheet as in the section above, and writes no `data-theme` of its own: your `ThemeSource` sets it.

A map drawn by `mountMap` or `<mapcairn-map>` ([the browser route](browser-route.md)) takes the same stylesheet. Put a class of your own on the element you pass to `mountMap`, or on the tag, use it as the scope, and link the generated file after `browser.css`. `createThemeStylesheet` is a function, so a page with no build step cannot call it: run it in Node when you prepare your site ([the theming guide](theming.md#with-no-build-step) has a script), importing it from `@mapcairn/sdk/theme`, and generate the file again when you upgrade until `1.0.0`. The names it writes are the same in `browser.css` and `tokens.css`, and from `1.0.0` a file keeps applying through `1.x`. A browser test loads a themed map for each page and checks the colours on its element.

- **Light and dark.** A mounted map writes its theme on its own element, so the stylesheet reads the theme from `data-theme` on the scope element, and your colours follow whichever theme the map shows: the `theme` option, the device, or a choice in Settings, whatever `<html>` says. Put the class on the element the map is mounted on, as above, so the scope element is the one that has the attribute. A scope on an element around the mount, or the `:root` scope, reads `<html data-theme>` or the device's setting instead. The scope element's own `data-theme` must be `light`, `dark` or absent: another value, such as `auto`, matches no rule, so your colours do not apply.
- **Fonts.** The files hold no IBM Plex Sans. `fontFamily` names a face you supply with your own `@font-face`, served from your own origin or one your `font-src` allows. To use Plex without a theme, [declare it under the SDK's name](browser-route.md#fonts-and-colours).

### Design tokens file

`@mapcairn/theme/tokens.json` holds the design tokens in the [Design Tokens Community Group](https://www.designtokens.org/) format (`$type` and `$value`), so a design tool or a build script can start from the system without reading code. Install `@mapcairn/theme` to read it: the umbrella `@mapcairn/sdk` does not re-export it.

```js
import tokens from "@mapcairn/theme/tokens.json" with { type: "json" };
```

The file has three sets. `light` and `dark` hold what changes with the theme (the colour roles, the two shadows and the backdrop blur); `global` holds space, radius, type, size, focus, motion and layers. A token's path in its set is its path in `tokens` (`colour.surface`, `space.md`, `type.body.size`). The custom property names are private, so use these paths: the property behind a token is `--mapcairn-` and its path, joined with hyphens (`--mapcairn-colour-surface`), and `createThemeStylesheet` writes it for you.

Each colour role is an `oklch` colour with a hex fallback, and carries the lowest contrast it measures against the roles it is drawn on, in its description and in the `com.mapcairn` extension. The file holds the default colour set only: the opaque and `prefers-contrast: more` sets are not in the file.

Tracking (`em`) and the round radius (`%`) have no dimension in the format, so they are numbers with the unit in the `com.mapcairn` extension. The spring easing of the sheet is a CSS `linear()` value, which the format cannot express, and is left out.

The file is generated from the package's values (`pnpm run tokens:update`) and never edited by hand; CI fails when the committed file differs from what the values give.

## Add a basemap

`BASEMAPS` holds every basemap the SDK defines. A host builds a catalogue from `BASEMAPS`, or from its own definitions, with `createBasemapCatalogue`, and passes it as `Services.basemaps`. [Choose a basemap](../tasks/choose-a-basemap.md) has the picker and the credits. To define a basemap of your own, write a `BasemapDefinition`:

- Its `name` is a `DefinitionText`: a `MessageKey` (`basemap.<id>.name`, with the English in `EN_GB_CATALOGUE`, so a language can translate it), a `HostText` (`{ key, text }`, translated from `MessageCatalogue.definitionTexts`) or a plain string, which is shown as written and is what a basemap of your own host can use.
- A `raster` source is a tile URL template with 256 px tiles, and a `vector` source is a MapLibre style URL.
- Set the zoom limits, the provider credits and `appearance`.
- A credit in a basemap's `attribution` and in a data layer's `LayerDefinition.attribution` has one shape, `AttributionEntry`: `{ text, href? }`. A routing provider's `credits` (`RoutingCredit`) use the same `href`, with a `text` that may also be a message key or a host text.
- Allow the provider's origins in your page's Content Security Policy: read the style and its tile sets to find every host they request (sprite, glyphs, terrain), and add only those (see [Content Security Policy](content-security-policy.md)).

This is a whole raster basemap, added to the SDK's own. `id`, `name`, `source`, `minZoom`, `maxZoom`, `attribution` and `appearance` are required; `thumbnail`, `swatch` and `nonCommercial` are optional:

```ts check
import {
  BASEMAPS,
  createBasemapCatalogue,
  type BasemapDefinition,
} from "@mapcairn/sdk";

export const surveyMap: BasemapDefinition = {
  id: "survey",
  name: "Survey map",
  source: {
    kind: "raster",
    tileUrl: "https://tiles.example.org/{z}/{x}/{y}.png",
    tileSize: 256,
  },
  minZoom: 0,
  maxZoom: 18,
  attribution: [
    { text: "Example Survey", href: "https://example.org/copyright" },
  ],
  appearance: "light",
};

export const basemaps = createBasemapCatalogue([...BASEMAPS, surveyMap], "bright");
```

A provider whose licence the reusable SDK packages must not carry, or whose volunteer-run server should not be sent the traffic of every app built on the SDK, or that asks to be told of use, is not added to `BASEMAPS`. Define it in your host instead, pass it to `createBasemapCatalogue` with the SDK's definitions you offer, and set `nonCommercial: true` if the licence bars commercial use. The picker shows a preview image from `thumbnail`, a root-relative path to a file your host serves; the SDK ships no image files. A basemap with none shows a plain swatch, so set `swatch`, a hex colour of your own, for one that is not light, so its picker tile does not look like the default.

The default basemap follows the theme until a visitor chooses one: Bright in the light theme and Fiord in the dark theme. A host sets its own with `createBasemapCatalogue(basemaps, defaultId, { light, dark })`: `defaultId` is the fallback and a theme left out uses it. `Settings.basemapId` is `null` until the visitor picks a basemap; read the basemap to draw with `resolveBasemapFor(catalogue, id, theme)`.

To add a basemap to the reference site in this repository, follow [Add to the reference site](add-to-the-reference-site.md#add-a-basemap).

## Add a data layer

A layer is data, not code: one `LayerDefinition`. [Layer definitions](layer-definitions.md) has a minimal example and the keys of each kind: tiles, feeds, polygons and lines, heatmaps, vector tiles, queries for what is in view and identify. [Add a layer](../tasks/add-a-layer.md) gives a definition to the services and turns it on. [Serving layers to MapCairn](serving-layers.md) says which kind fits which server, what each costs it, and how to point a layer at an OGC API Features, WMS or WMTS service ([worked examples](serving-layers.md#services-that-speak-open-standards)). To add a layer to the reference site in this repository, follow [Add to the reference site](add-to-the-reference-site.md#add-a-data-layer).

## Supply layers at runtime

A host with a server of its own usually holds its layer metadata in that server's format, not as MapCairn definitions. [Serving layers to MapCairn](serving-layers.md) covers what a host's server should serve and how `createRuntimeLayerCatalogue` behaves. To turn the server's format into definitions, a host writes a mapper. `examples/embed/src/mapServerLayers.ts` in this repository is a sample, for a made-up server whose answer is a constant, so nothing is requested.

The mapper builds definitions from what the SDK already offers, and meets these limits:

- **An id** is lowercase letters, digits and hyphens, so `Huts_2024` becomes `huts-2024`. Take braces out of a label so a server cannot open a template placeholder.
- **Colours** come from the palette in order and never from the server: the palette has five ordinal colours and seven categorical ones. A rule has at most five classes, or six values and the class for every other value, and equal intervals need at least two classes. The SDK's point styles take `steps` and no `intervals`, so equal intervals map for polygons and lines only.
- **A polygon or line coloured by a field** also needs a label that names that field, because the SDK needs a second signal beyond colour.
- **A tile service** becomes a raster layer whose legend is on the ordinal colours, so the legend has at most five entries. Where the provider draws its own colours, the legend rows are words only, with no `colour`.

The mapper does not check what it makes. A layer it cannot use becomes a candidate the catalogue skips, as `partitionDefinitions` does for any definition, and `onSkipped` gets the layer's id and each problem as a `path: message` line, for example `source.fields.title: is required`. The checks stay in core, and the layers around a skipped one are unaffected. The mapper's input should be typed, and a host that receives raw JSON checks that it is an object with a `layers` array before it maps it. Test the mapper with a payload it can map and one it cannot, as the sample's `mapServerLayers.test.ts` does.

### Cancel a load when the map goes

The `layers` option may be a function, `LayersLoader`, in place of a list. It is called with one argument, `{ signal }`, and `signal` fires when the map is destroyed, so a request that is still running can stop:

```ts check
import type { LayerDefinition, LayersLoader } from "@mapcairn/sdk";

const layers: LayersLoader = async ({ signal }) => {
  const response = await fetch("/api/layers", { signal });
  return (await response.json()) as LayerDefinition[];
};
```

A function that takes no parameter still works. Each load is given a new `{ signal }` object, and the signal is the same for the life of the map. The argument is an object so that a later `1.x` release can add members to it without breaking a function written before.

A host with its own server also needs a way to sign requests. [The public API](public-api.md#contracts-for-a-host-with-its-own-server) lists which contracts exist and which are planned.

## Let people select features

A feature's card has a Select toggle when the page gives the map a store for the selected set, and only then. The store is a `FeatureSelection`: `getState()` returns the references in selection order, `subscribe(listener)` returns how to stop, and `add`, `remove`, `replace` and `clear` change it, up to its `limit`. Each reference is a layer id and a feature id, the pair a tap reports as `featuretap`.

Make one with `createMemoryFeatureSelection({ limit })` (200 at most unless you give another), or write your own, for instance one that keeps the set on your server: keep a local copy, write behind it, and call the subscribers when it changes or when it loads. `runFeatureSelectionContract` from `@mapcairn/core/contracts` (`@beta`) checks a store of your own. Pass it as `services.selection`; the browser route re-exports the factory, `featureRefKey` and `DEFAULT_SELECTION_LIMIT`:

```ts check
import { createMemoryFeatureSelection, mountMap } from "@mapcairn/sdk/browser";

const selection = createMemoryFeatureSelection({ limit: 50 });
const element = document.getElementById("map");

if (element) {
  mountMap(element, {
    tools: ["layers"],
    services: { selection },
  });

  // A list, a count or a Clear button of your own reads the store. `subscribe`
  // returns the function that stops listening, for when your list goes away.
  selection.subscribe(() => {
    console.log(`${selection.getState().length} selected`);
  });
}
```

What the map does with the store:

- The toggle is on the card of a feature from a feed layer, whether the card was opened by a tap, by the `I` key or from a layer's list. It is a button with `aria-pressed`, reached with Tab and pressed with Enter or Space. The card of what a tap found on a raster layer has none.
- Each press is announced once, and never replaced by a message that follows it closely: "Added Gauge 4. 5 selected." or "Removed Gauge 4. 4 selected." A press past the limit changes nothing and says "The selection holds 200 at most. Nothing was added."
- The selected features are marked on the map with a ring and a check, or a dashed outline, so colour is never the only signal.
- A change your page makes in the store is drawn but not announced, so loading a saved set is silent. A reference to a layer that leaves the catalogue is dropped, once and in one message.

The map has no list of the selected features, count, clear action or selection by area: build what you need over `getState()` and `subscribe()`. Use real, stable feature ids in your layers' data, because a feature with no usable id is given its position in the list, which changes between loads and would select the wrong feature in a saved set. A reference to a layer or feature that is not there is shown as "not shown" and is never fetched. The set is not written to the link, and the SDK stores and sends nothing about it. If your store keeps the set on a server, say so in your privacy notice.

## Add a routing provider

The Directions tool appears only when `services.routing` exists, and the SDK ships no provider. To offer directions, write one adapter and pass it as `routing` in the `Services` your app builds, as "Register it" under "Write a search provider" shows.

1. Implement `RoutingProvider` from `@mapcairn/core`. `route({ stops, mode, signal })` returns one line feature for each leg with its distance in metres and time in seconds, and `reachableArea({ origin, minutes, mode, signal })` returns polygon features. `reachableArea` is optional: a service that finds routes only leaves it out, and the Directions panel then offers no travel-time areas. Reject only with `RoutingError`: a request failure kind (`network`, `unauthorised`, `rate-limited`, `server`, `invalid`, see [Errors and cancellation](#errors-and-cancellation)), or `no-route`, `unsupported` or `aborted`. Honour the `AbortSignal`. Keep to the service's usage limits inside the adapter and send no cookies.
2. Run `runRoutingProviderContract` against it with a scripted `fetch`, and add recorded sample responses as fixtures. Read every body, an error body included, through a bounded reader with a limit that fits the service, and make the contract subject lower it so `respondWithOversizeAnswer()` stays small: an answer over the limit must fail as `invalid`.
3. Register it as `routing` in the `Services` your app builds. Nothing else in the app names it.
4. Say what your service asks you to credit. Give the provider a `credits` list, such as `[{ text: "Routing by Example", href: "https://example.org/terms" }]`. `<mapcairn-map>` lists them in the map credits while a route or area is drawn; a `text` may be a message key or a host text, shown in the active language. The link is `href`; a provider written in plain JavaScript that still says `url` gets no link, and nothing warns, so only the type catches the rename.
5. Allow its origin in your page's `connect-src` (see [Content Security Policy](content-security-policy.md)). The element shows the Directions panel's neutral default note, so say who receives a request in text of your own with `notes.routing`.

Send a referrer only where the service's terms ask for one, and then only your site's origin: a browser never puts the address fragment in a Referer. The SDK carries no provider's terms. Read your provider's terms before you use a public server ([Use the public services responsibly](#use-the-public-services-responsibly) lists those of the OpenStreetMap services), and a host that is commercial, has high traffic or needs the service to stay up should run its own routing service. Leave `routing` out and the Directions button, panel and overlays are never mounted, so a host without a service carries no dead controls. To change the reference site's provider, follow [Add to the reference site](add-to-the-reference-site.md#add-a-routing-provider).

## Write a search provider

The search box, the address lookup on the pin card and the map's move to a result all work on two ports from `@mapcairn/core`, and the SDK ships no adapter for a named service, because a service's terms must not travel inside an SDK package. A host writes its own, over a geocoder it runs or is allowed to use, or over an index it owns. `examples/embed/src/placeSearch.ts` in this repository is a sample over a few invented places held in memory.

### The two ports

`SearchProvider` is required (`Services.search`) and has two methods:

- `search(query, { bias, limit, signal })` resolves a `SearchResult[]`, best match first, empty when nothing matches.
- `reverse(position, { signal })` resolves the `SearchResult` at a position, or `null` when there is none.

`SuggestionProvider` is optional (`Services.suggestions`) and has one, `suggest(query, { limit, signal })`, which resolves `SearchResult[]` for text the person has only partly typed. It is a port of its own because a service that suits a submitted search often forbids a request on every keystroke. Leave it out and the search box keeps submit-only search; see [Add search suggestions](#add-search-suggestions). A provider that has nothing to suggest resolves `[]`, and the search box then lists nothing and still searches on Enter.

Every `SearchResult` has these fields (`packages/core/src/ports/search.ts`):

| Field            | Meaning                                                                                                                                            |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`             | A string that names the place in this answer. The search box uses it as the option's key, so two results in one answer must not share one.         |
| `label`          | The place's short name, which the search box shows and puts in the box when the person picks it.                                                   |
| `secondaryLabel` | Optional. What helps tell places of one name apart, such as the parish or town.                                                                    |
| `centre`         | `{ lat, lng }`, in degrees. Required.                                                                                                              |
| `bounds`         | Optional `{ south, west, north, east }`. When present, a host that follows the reference site fits the map to it instead of centring on the point. |

Moving the map is not the provider's job: the element moves it to the result the person picks, fitting `bounds` when there are some and otherwise centring at a fixed zoom, as `showResult(result)` on the element and its handle does for a result your page found itself. A provider that gives only `centre` still works, but frames a glen or a lake as a point.

### What the search box and the provider each do

The search box searches only when the person submits, for at least two characters after trimming. It answers a typed coordinate pair itself, without the provider, and aborts the request before a new one starts, so a provider never needs to track which answer is current. When a search finds exactly one place, the box goes straight to it, as long as it still has focus, and announces "Showing {label} on the map." instead of the count. `<mapcairn-map>` passes no `bias`, so a provider can ignore it.

The provider owns what is particular to its service: building the request, mapping the answer, and keeping to the service's usage limits (such as a minimum time between requests), since every caller shares them. For a blank query it resolves `[]` or rejects with a `SearchError`; the contract accepts either, and resolving `[]` without a request is simpler and sends nothing.

### Errors and cancellation

Reject only with these two, and do not let a raw `TypeError` or `SyntaxError` escape:

- `SearchError`, with a `kind` and, when an answer came, its HTTP `status`. The kinds are the `RequestFailureKind`s every port's error shares: `network` (no answer: a refused connection, CORS, a timeout or a device with no connection), `unauthorised` (401 or 403, such as a service behind a login whose session has ended), `rate-limited` (429), `server` (5xx) and `invalid` (any other status, or a body that is not what the service documents). `failureKindForStatus(response.status)` gives the kind for an error status. Do not try to tell whether the device is offline: the search box reads that from `DevicePreferences` and says so for a `network` failure. It shows a message for each kind and a "Try again" button, treats any other error as `network`, and a kind it does not know as `invalid`. More kinds may be added in a minor release (see [Public API](public-api.md#how-the-api-grows-within-1x)), so code of your own that switches over `kind` handles an unknown one in its `default` branch.
- `PortAbortError`, when the `AbortSignal` fires. The search box ignores it: an aborted request never changes what is shown or reaches the live region.

To honour the signal, throw `PortAbortError` at the start if `signal.aborted` is already true, pass the signal to `fetch`, and turn the `AbortError` that `fetch` rejects with (or any failure after `signal.aborted` became true) into `PortAbortError`. `getJson` in the sample's `placeSearch.ts` does all three. Before and after, for a provider written against an earlier release:

```ts no-check
// Before
throw new SearchError(navigator.onLine ? "failed" : "offline");
if (!response.ok) throw new SearchError("failed");

// After
throw new SearchError("network");
if (!response.ok) {
  throw new SearchError(failureKindForStatus(response.status), undefined, {
    status: response.status,
  });
}
```

### Map an answer to results

Keep the mapping in small functions that take the service's raw item and return a `SearchResult` or `null`, and drop an item that has no usable position instead of failing the whole answer.

A service that returns a GeoJSON `FeatureCollection`, as several open geocoders do, puts the point in `geometry.coordinates` as `[longitude, latitude]` and, when it has one, the extent in `bbox` as `[west, south, east, north]` (RFC 7946). Some services use a different order for their own extent field, so read the service's documentation and test with a recorded answer.

```ts check
import type { Bounds, SearchResult } from "@mapcairn/sdk";

interface GeocoderFeature {
  readonly geometry?: { readonly coordinates?: readonly number[] };
  readonly bbox?: readonly number[];
  readonly properties?: {
    readonly id?: string;
    readonly name?: string;
    readonly region?: string;
  };
}

function toBounds(bbox: readonly number[] | undefined): Bounds | undefined {
  if (bbox?.length !== 4) {
    return undefined;
  }
  const [west, south, east, north] = bbox as [number, number, number, number];
  return { south, west, north, east };
}

function toResult(feature: GeocoderFeature): SearchResult | null {
  const [lng, lat] = feature.geometry?.coordinates ?? [];
  const { id, name, region } = feature.properties ?? {};
  if (
    typeof id !== "string" ||
    typeof name !== "string" ||
    typeof lng !== "number" ||
    typeof lat !== "number"
  ) {
    return null;
  }
  const bounds = toBounds(feature.bbox);
  return {
    id,
    label: name,
    ...(region ? { secondaryLabel: region } : {}),
    centre: { lat, lng },
    ...(bounds ? { bounds } : {}),
  };
}
```

A plain JSON endpoint is the same job with that endpoint's names: the sample's service sends `{ results: [{ id, name, area, lat, lon, box }] }`, with `box` as `[south, west, north, east]`, and `toSearchResult` in its `placeSearch.ts` maps one item. Check each field's type before you use it, since the body comes from outside your code.

### Test it with the contract suite

The SDK's contract suites check what the ports promise: the shape of a result, an empty array for no match, each `SearchError` kind, `PortAbortError` before and during a request, and `null` from `reverse` when there is no place. Run them against your adapter with the network scripted:

```ts no-check
import {
  runSearchProviderContract,
  runSuggestionProviderContract,
} from "@mapcairn/sdk/core/contracts";

runSearchProviderContract("MySearchProvider", () => {
  const scripted = scriptedFetch(); // your test double for the service
  return {
    // A small limit keeps the oversize answer below small.
    provider: new MySearchProvider({ fetch: scripted.fetch, maxResponseBytes: 1024 }),
    controls: {
      willReturn: (results) => scripted.answerWith(results),
      willFail: (kind) => scripted.failWith(kind), // "network", "unauthorised", "rate-limited", "server" or "invalid"
      respondWithOversizeAnswer: () => scripted.answerWithBytes(2048),
      hold: () => scripted.holdUntilAborted(),
    },
  };
});
```

`create` is called for each test, so every test gets a fresh provider. `willReturn` makes every later `search` return those results and `reverse` return the first, or `null` for an empty list; `hold` keeps the next request pending until its signal aborts, so the double must reject with an `AbortError` when `init.signal` fires. `respondWithOversizeAnswer` makes every later request read an answer larger than the limit your provider puts on the size of an answer (lower the limit in the subject so the answer stays small), and the suite requires the request to fail as `invalid`. `runSuggestionProviderContract` takes the same controls. Read the body through a bounded reader of your own, so a service cannot make the page hold an answer of any size. The suites import `vitest`, which `@mapcairn/core` declares as an optional peer, so the host installs it with its tests. The contract does not check your mapping of a real answer, so also test it with recorded answers from the service, a bad item, a body that is not JSON and an HTTP error.

An adapter of your own declares `credits` (the credit its engine asks for) and `urlPlaceholders` (the names its engine fills in a tile URL, such as `z`, `x` and `y`), both readable before `mount`, so the element may call `createMapAdapter` once before its services are built, when the page gives `layers`, and uses that adapter for the first draw. Layer validation takes the second as `ValidationOptions.urlPlaceholders`, so a layer's tile URL can use those names and no others without a control. The map adapter's contract suite, `runMapAdapterContract`, runs the cases for `refreshLayer`, `setLayerOrder` and `setLayerOpacity` too (all `@beta`), so an adapter has to implement them. `setLayerOrder(ids)` sets the stack of data layers, bottom first, as the order of `#layers=` in a link; [The order layers are drawn in](layer-definitions.md#the-order-layers-are-drawn-in) says how a layer the list does not name is placed. `setLayerOpacity(id, opacity)` makes the layer under `id` see-through, from 0 to 1, whatever its kind, without a request; it replaces the `opacity` fields of `MapTileOverlay` and `MapHeatmapStyle`, so an adapter reads a layer's opacity only from this call. A contract harness implements the control `layerOpacity(id)`, which reports the opacity the engine draws a layer with; `DrawnLayer` does not report it.

### Register it

Pass the provider in the `Services` the app is built from. Without `search` the interface has no search box and no address lookup. Set `search` and, if you have one, `suggestions`:

```ts no-check
const services = createBrowserServices({
  createMapAdapter,
  search: new MySearchProvider(),
  suggestions: new MySuggestionProvider(),
});
```

The element takes the result as `services`, and nothing else in the app names the provider. If the service is on another origin, allow it in the page's `connect-src` (see the [Content Security Policy guide](content-security-policy.md)).

### Tell visitors what is sent

A search provider sends data to whatever its service is, so the host's privacy text must say so plainly. By default these requests are sent:

- A submitted search sends the query text to the service, and with it whatever the browser always sends, such as the visitor's IP address and user agent. With a `SuggestionProvider`, the text typed so far is sent as the person types, which is more than a submitted search sends, so the text must say that too.
- The address lookup on the pin card sends the pin's position, rounded to four decimal places (about 11 m) by `roundForLookup`, and only when the person asks for it.
- A `bias` box shows roughly which area the person is looking at. `<mapcairn-map>` passes none, so a provider that sends a box of its own must say so in the host's privacy text.
- The visitor's language is sent only if the adapter sends it (see the [translation guide](translate-the-sdk.md)).

The words are the host's. The element takes `notes.pinLookup` for the line under "Look up address" and `notes.privacy` for Settings, and `privacyHref` for the policy link (a path on your site or an `http` or `https` address; with neither `notes.privacy` nor `privacyHref`, Settings has no Privacy part). The defaults name no service because the SDK does not know which one a host uses.

## Add search suggestions

The search box suggests places as the person types only when `services.suggestions` exists, and the SDK ships no provider, because a service built for typing has its own terms. To offer suggestions, write one adapter and register it, as for routing:

1. Implement `SuggestionProvider` from `@mapcairn/core`. `suggest(query, { limit, signal })` resolves `SearchResult`s, each with a centre and optionally an extent, so picking one needs no second lookup. Reject only with `SearchError` (`network`, `unauthorised`, `rate-limited`, `server`, `invalid`) or `PortAbortError`, give each request a timeout, keep to the service's usage limits inside the adapter, and send no cookies or referrer.
2. Run `runSuggestionProviderContract` against it with a scripted `fetch`.
3. Register it as `suggestions` in the `Services` your app builds. Leave it out and the search box keeps submit-only search.
4. Allow its origin in `connect-src`, and say in your privacy text that the text typed so far goes to the service as the person types. That is more than a submitted search sends.

When to ask is not the adapter's job. The search box waits for a pause in typing, asks for at least three characters, cancels what a newer keystroke supersedes, stops for a cooldown after repeated failures and announces once that suggestions are unavailable. A public service has terms of its own (see [Use the public services responsibly](#use-the-public-services-responsibly)): read them, and a host that is commercial, or that expects real traffic, should run its own server. To change the reference site's provider, follow [Add to the reference site](add-to-the-reference-site.md#add-search-suggestions).

## Use the public services responsibly

The reference site uses four services that volunteers and donors run for OpenStreetMap, and a host can point the same adapters at them. They are for trying the SDK and for modest use, not for a production site's traffic. Each one has its own published policy, which can change, so read it before you rely on it and again when you ship. The SDK packages carry none of these terms and name none of these servers.

| Service                                 | Policy                                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Nominatim search (OpenStreetMap)        | <https://operations.osmfoundation.org/policies/nominatim/>                                                    |
| OpenStreetMap standard tiles            | <https://operations.osmfoundation.org/policies/tiles/>                                                        |
| Valhalla routing (FOSSGIS)              | <https://fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen> (German, with an English version below it) |
| Photon suggestions (`photon.komoot.io`) | <https://photon.komoot.io>, under "Terms of Use"                                                              |

What each policy asks:

- Nominatim allows at most one request a second for the whole site, not for each visitor, and asks for a valid Referer or a User-Agent that identifies the application. It asks for visible attribution, and says an app must be able to switch the service at its request without a software update, which is what the adapter's `endpoint` option is for. It forbids auto-complete search, so do not build suggestions as you type on it. It also forbids systematic queries and reselling results, and says its terms may change without notice.
- The OpenStreetMap tile server needs visible attribution, a valid Referer from a web page and caching that follows the response headers (at least seven days when they cannot be read). A page must not set a `Referrer-Policy` that stops the Referer being sent. Bulk download and offline use are not permitted, and availability is best effort with no guarantee.
- The FOSSGIS Valhalla server allows one request a second, asks for attribution with a link to <https://www.openstreetmap.org/fixthemap>, a way to contact the site's operator and a Referer where that is possible. Commercial use is allowed only when routing is not a substantial part of the offering, and high-traffic sites are not permitted. It may change or stop the service without notice and promises no availability.
- Photon says only that you may use the API but should be fair, that extensive use is throttled, and that it does not guarantee availability and may change terms.

If your site is commercial, has real traffic or has to stay up, run your own servers or pay a provider, and give each adapter your address: `NominatimSearchProvider`, `PhotonSuggestionProvider` and `ValhallaRoutingProvider` take an `endpoint`. For tiles, choose a provider whose terms fit or serve your own, as [Add a basemap](#add-a-basemap) shows. Nominatim, Photon and Valhalla are open source and can be run by you. Allow each new origin in `connect-src` (see [Content Security Policy](content-security-policy.md)).

For code that follows these policies, read the host's adapters in `packages/web/src/adapters`: `search` (`NominatimSearchProvider`, `PhotonSuggestionProvider`), `routing` (`ValhallaRoutingProvider`) and `shared` (`RequestSpacer`, which keeps requests apart by the service's minimum interval). They are the host's code, not part of an SDK package, so copy what you need and check it against the policy of the service you use. Tell visitors what each request sends, as [Tell visitors what is sent](#tell-visitors-what-is-sent) says.

## Serve a host that sits behind a login

The SDK never shows a login screen and never stores a credential. A host whose layers, tiles or services need a signed-in person tells the SDK how to authenticate with one function, `requestInit`, on the options of each adapter that makes a request. It is the type `RequestHook` from `@mapcairn/core`:

```ts no-check
requestInit(request: { url: string }) => { headers?, credentials? } | undefined | Promise<...>
```

It is called for each request, so a token can be refreshed between calls, and it can set headers and a credentials mode (`omit`, `same-origin` or `include`) and nothing else: the method, body, signal and referrer policy stay the SDK's. Without it, the host's own fetch adapters send no cookies, as before.

The hook is called for every request, a public basemap's included, and what it returns goes to whoever the URL names, so the example below adds a bearer token for the host's own server and returns nothing for any other origin. The same function goes to `FetchLayerSource`, the search and routing providers and the map adapter. An adapter you write or copy applies it with `resolveRequestHook(hook, url)`, which returns the checked headers and credentials mode and throws an `Error` with the fixed message `The request hook failed.` for a hook that fails or gives anything malformed; answer that as `network`, as for a `fetch` that fails, using the message and nothing else. The header names it returns are lower case, so merge them with your own without regard to case (`Headers.set` does), and send `omit` as the credentials mode when it gives none. A page that uses the no-build `@mapcairn/sdk/browser` bundle cannot call it: the bundle carries its own copy and does not export it.

A page that draws its map with `mountMap` from `@mapcairn/sdk/browser` (the [browser route](browser-route.md)) builds no adapter of its own, so it gives the function as the `requestInit` option of `mountMap`: `mountMap(element, { requestInit })`. It reaches the engine's requests (tiles, styles, sprites, glyphs and an image export) with the same rules as the adapter option. It does not reach the providers in `services`, which each take their own `requestInit`. The `<mapcairn-map>` element of the bundle takes no hook.

```ts check
import type { RequestHook } from "@mapcairn/sdk";
import { createMapLibreMapAdapter } from "@mapcairn/sdk/adapter-maplibre";

export function adapterForSignedInHost(
  apiOrigin: string,
  getToken: () => Promise<string>,
  loadWorkerUrl: () => Promise<string>,
) {
  const requestInit: RequestHook = async ({ url }) =>
    URL.canParse(url) && new URL(url).origin === apiOrigin
      ? { headers: { Authorization: `Bearer ${await getToken()}` } }
      : undefined;
  return createMapLibreMapAdapter({ loadWorkerUrl, requestInit });
}
```

`FetchLayerSource` is in `@mapcairn/sdk/browser-services`: pass `layerSource: new FetchLayerSource({ requestInit })` to `createBrowserServices`. `NominatimSearchProvider`, `PhotonSuggestionProvider` and `ValhallaRoutingProvider` are the reference host's code in `packages/web/src/adapters`, so a host that copies one has the option, and a host's own adapter takes `requestInit` by the same name and merges the headers and credentials mode it returns into the init it passes to `fetch`, with no other change to it. `createMapLibreMapAdapter` applies it through the engine's request transform, so tiles, styles, sprites and glyphs are covered, and so is an image export. The engine has no `omit` mode, so a hook that asks for it leaves the engine's default, which sends cookies to the same origin only. A tile or style that needs a cookie from another origin needs `include`.

The hook sees the whole URL of a request, search text and positions included, so do not log it, and only its first URL. If the host's own server redirects to another origin, a browser keeps custom headers on the redirect and, by the current specification, strips only `Authorization` (older browsers differ), so send a bearer `Authorization` header, or keep redirects on your own origin. The SDK's fetch adapters send `omit` when the hook sets no credentials mode; the map adapter leaves the engine's default, which sends cookies to the same origin only.

Across origins, any custom header, `Authorization` included, makes the browser send a preflight request, so the host's server must allow it in `Access-Control-Allow-Headers`. `credentials: "include"` needs a non-wildcard `Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials: true`. Headers returned for a public provider's URL can make that request fail, so scope the hook by origin.

The hook must settle quickly. A request waits for it, and the caller's abort signal does not cut that wait short, so a hook that never settles leaves the request pending.

`FetchLayerSource` never keeps or shares an answer it asked for with headers or a credentials mode from the hook, and asks the browser not to store it (`cache: "no-store"`), so its own caches cannot hand it to a later person. Your server should still send `Cache-Control: private, no-store` (or `Vary: Authorization`) on authorised answers, because the engine's tile requests go through the browser cache. The engine's own tile cache is not under the SDK's control, so when a person signs out, create a new layer source and a new map adapter (and drop the old map) instead of reusing them.

What the SDK promises, and what each adapter's tests hold it to:

- No value the hook returns, and nothing derived from it, reaches a URL, a shared link, storage or a client error report. The hook's result is copied once into a new record (header names in lower case) that goes to `fetch` and is not kept, and the host's own object is not read again.
- In `FetchLayerSource` and the search and routing providers, a `401` or `403` answer is an error of kind `unauthorised`, with the `status` and no headers. The host decides what to do: refresh the token for the next request, or send the person to sign in.
- In those adapters, a hook that throws or rejects, or that returns anything malformed (a credentials mode that is not `omit`, `same-origin` or `include`, headers that are not a plain record of valid names and values, such as a `Headers` instance or a value with a newline or a character past Latin-1, or an object whose getters or proxy traps throw), fails the request as `network`, with a fixed message and none of what the hook threw, so a token in its own error stays out of a report. In the map adapter the same hook failure rejects the engine's request, and a refused tile or style goes through the engine's own failure events, as any other does.

The reference site passes no hook, so it sends nothing it did not before.

## Add commands to the command palette

The map has a command palette: a dialog that lists commands in groups and finds them as a person types. A command is data, and the page registers a source of them on the element or on the handle `mountMap` returns:

```ts check
import type { MapCairnMapElement, PaletteGroup } from "@mapcairn/sdk";

declare const element: MapCairnMapElement;

const pages: PaletteGroup = { id: "pages", title: "Pages", order: 10 };

const stop = element.registerCommands(() => [
  {
    id: "about",
    title: "About this map",
    group: pages,
    keywords: ["help", "credits"],
    run: () => location.assign("/about"),
  },
]);

element.openPalette();
```

A source is a function the palette calls each time it opens and again just before it runs a command, so it can list what exists at that moment. `registerCommands` returns a function that removes the source, and calling it again does nothing. It works before the map is drawn, the source stays when the map is drawn again, and `destroy()` ends it. A command has an `id`, a `title`, a `group` (an `id`, a `title` and an `order`) and `run`, which may return a promise, and optionally `keywords` that also match, a short `detail` such as "On", an `enabledWhen` that hides it by returning `false`, and an `unavailableReason` that shows the command as unavailable, with the reason, while it returns text. The `title`, `group.title`, `keywords`, `detail` and the reason are plain text or a message key, which the palette words in the language in use. A command of yours beats one of the SDK's with the same `id`.

The SDK registers commands of its own for the tools and data the page gave the map, and each has a stable `id` you can replace or hide with a source of yours: `mapcairn.tool.layers`, `mapcairn.tool.directions`, `mapcairn.tool.draw`, `mapcairn.tool.settings` and `mapcairn.tool.locate` for the tools; `mapcairn.layer.<layer id>` for each data layer; `mapcairn.basemap.<basemap id>`; `mapcairn.shape.<flat or globe>`; `mapcairn.drawing.<shape id>` for each finished drawn shape, which selects it, opens Draw on it and shows it on the map; `mapcairn.theme.<system, light or dark>`; and `mapcairn.units.<metric or imperial>`. A tool command opens its panel and leaves one that is already open as it is. When the page has the search tool, typing at least two characters adds a "Search for ..." row that hands the text to the search box when it is chosen.

`openPalette()` shows the dialog, and does nothing before the interface has drawn or after `destroy()`. The `commands` tool adds a Commands button, in the search pill when the map has `search` (and in the bar when it does not, or where the map is too narrow for the pill to keep its placeholder), and the keyboard shortcut (Command + K on macOS, iOS and iPadOS, Ctrl + K elsewhere), and both call it. The shortcut works while focus is in the map; on a map with `main-landmark`, which is the whole page, it works from the page itself too, and never from a field outside the map. While the shortcut matches, the map claims the key, so the browser's own Ctrl + K does not run, the dialog open or not. Leave `commands` out of `tools` to turn the button and the shortcut off: nothing in the interface opens the palette then, and a page calls `openPalette()` from a control of its own. The button, the shortcut and the line in Help, which the tool turns on, need no provider. The dialog is a native modal, so the page behind it cannot be reached while it is open. Escape, the Close button or a tap outside it closes it and puts focus back where it was. A command that throws or rejects opens the dialog again with what the person typed and a message, and the cause goes to `console.error`. Matching runs on the device and the palette sends nothing while a person types; the Search row hands its text to the search box only when it is chosen, and the box makes its own one search then.

## Add an adapter

Define the port, write its fake and contract suite, and write the real adapter. A host that builds its own `Services` may supply any adapter that passes the port's contract suite (the suites import `vitest`, which `@mapcairn/core` declares as an optional peer, so the host installs it with its tests). `fileOpener` and `suggestions` are optional, as `routing` is: leave it out and the Shapes section has no Import control, or supply one, for example a native app's own picker, that passes `runFileOpenerContract`. To add a port to the SDK or the reference site, [`ARCHITECTURE.md`](https://github.com/MapCairn/mapcairn/blob/main/ARCHITECTURE.md#adding-an-adapter) has the steps.
