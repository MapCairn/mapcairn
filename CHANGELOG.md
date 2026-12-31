# Changelog

What changed in each release of the SDK packages: `@mapcairn/core`, `@mapcairn/map`, `@mapcairn/theme`, `@mapcairn/adapter-maplibre` and `@mapcairn/sdk`. `@mapcairn/react` was in the release set until `0.3.0` and is no longer released, and `@mapcairn/adapter-maplibre` and `@mapcairn/sdk` joined the set at `0.1.0-rc.3`. They are released together under one version, so one list covers all of them, newest release first.

Each entry says what you can now do and what to change when you upgrade, grouped by what it means for someone using the SDK. The same text is the body of the GitHub Release. The style guide is in `docs/guides/releasing.md`.

## 1.0.3 (2026-12-31)

### What got better

- Nothing in the packages changes from 1.0.2 except the version number, so there is nothing to do when you upgrade. This is the first release that moves the `next` tag on npm by itself, so installing `@next` no longer gives you something older than `latest`. ([#1890](https://github.com/MapCairn/mapcairn/pull/1890))
- Node 26 is now supported alongside Node 24. The [supported versions guide](https://github.com/MapCairn/mapcairn/blob/main/sites/docs/docs/guides/supported-versions.md) says what is checked on each. ([#1889](https://github.com/MapCairn/mapcairn/pull/1889))

## 1.0.2 (2026-12-28)

### What got better

#### @mapcairn/theme

- The IBM Plex Sans files behind `fonts.css` come from version 6 of the font package. Text keeps its size and spacing, so nothing in your layout moves. ([#1882](https://github.com/MapCairn/mapcairn/pull/1882))
- `fonts/OFL.txt` carries the font's new license text. It is still the SIL Open Font License 1.1, and it now names "Plex" as a Reserved Font Name: if you change the font files yourself, read what the license says about naming your version. ([#1882](https://github.com/MapCairn/mapcairn/pull/1882))

## 1.0.1 (2026-12-28)

### What got better

**Sharing and the page address**

- "Copy link with shapes" names the view, the basemap and the layers the map shows, even before the map has moved. A layer you turn on as soon as the catalog is ready is in the link too. ([#1864](https://github.com/MapCairn/mapcairn/pull/1864), [#1865](https://github.com/MapCairn/mapcairn/pull/1865))
- A change to the address that is still waiting to be written no longer lands on another page after a client-side navigation. ([#1864](https://github.com/MapCairn/mapcairn/pull/1864))

**The map element**

- `setView` and `showResult` called before the map has drawn are kept when the first basemap fails and the fallback draws. ([#1865](https://github.com/MapCairn/mapcairn/pull/1865))
- Choosing another basemap after the map engine has stopped starts the map again. ([#1865](https://github.com/MapCairn/mapcairn/pull/1865))
- A layer source that throws, or resolves to something it should not, shows as an error instead of leaving its layer loading for good. ([#1865](https://github.com/MapCairn/mapcairn/pull/1865))
- A property you set while moving the element from one container to another is kept, and `null` counts as `undefined` on every object property. ([#1864](https://github.com/MapCairn/mapcairn/pull/1864), [#1865](https://github.com/MapCairn/mapcairn/pull/1865))

**Keyboard and touch**

- Focus stays in place when you move a stop or a layer to the end of its list, choose a place in Directions, or use a draw button that then goes away. Tab wraps at the right control in a full-height sheet. ([#1865](https://github.com/MapCairn/mapcairn/pull/1865))
- Enter, Escape and the arrow keys no longer choose, close or move anything while an input method is using them. ([#1865](https://github.com/MapCairn/mapcairn/pull/1865))
- A handle drag that is interrupted by a second finger or a canceled touch ends where the finger last was. ([#1864](https://github.com/MapCairn/mapcairn/pull/1864))

**Shapes, files and coordinates**

- A valid polygon across the antimeridian, or one with a repeated position, is no longer refused as crossing itself. One whose edges do cross as drawn is now refused there, as it is anywhere else, so a link made with 1.0.0 leaves out that shape. ([#1864](https://github.com/MapCairn/mapcairn/pull/1864), [#1865](https://github.com/MapCairn/mapcairn/pull/1865))
- The area of a ring that goes all the way around the world, or around a pole, is right. ([#1865](https://github.com/MapCairn/mapcairn/pull/1865))
- More of what people paste and import is read: GPX coordinates written `.5` or `5.`, WKT such as `MULTIPOLYGON (EMPTY, ...)`, and MGRS references of 100 m and 1 km at the edge of a band. `26.2 E28.3` is read as latitude 26.2, longitude 28.3, where 1.0.0 swapped them. ([#1864](https://github.com/MapCairn/mapcairn/pull/1864), [#1865](https://github.com/MapCairn/mapcairn/pull/1865))
- Undo that brings back an unfinished shape brings back its drawing mode. ([#1864](https://github.com/MapCairn/mapcairn/pull/1864))

**Data layers**

- A feature with no value for a stepped color takes the color of the first step, and one with no heatmap weight counts as 1. Both counted as 0 before, so a layer with gaps in its data can look different. ([#1864](https://github.com/MapCairn/mapcairn/pull/1864))
- A heatmap weight written as text is read as a number, and a heatmap in a vector tile layer follows the layer's zoom window. ([#1865](https://github.com/MapCairn/mapcairn/pull/1865))

**Packages**

- `@mapcairn/sdk/browser` carries MapLibre GL JS 6.23.1. The peer range stays at `^6.21.0`, so an app that installs the engine itself does not have to change its version. ([#1879](https://github.com/MapCairn/mapcairn/pull/1879))

## 1.0.0 (2026-12-23)

### What is new

**The browser's services in one call.** `createBrowserServices`, from `@mapcairn/sdk/browser-services`, builds what a page needs around the map: position, clipboard, files, theme, the page address, stored settings and the layer source. Pass it your map adapter, and any service of your own replaces the one it would build. ([#1847](https://github.com/MapCairn/mapcairn/pull/1847))

**Passing the MapLibre adapter to the element is a stable part of the API.** `createMapLibreMapAdapter` and handing its result to `<mapcairn-map>` are covered by the 1.x promise. ([#1845](https://github.com/MapCairn/mapcairn/pull/1845))

### What got better

- The interface, the packages and the documents are in American English, and dates read "November 21, 2026". Metric is still the default in every language, and imperial units are one choice away in Settings.
- Links people have already shared open as they did. A shapes file exported by an earlier release still opens too, circles included.
- The links in the package READMEs all lead somewhere: the one to Get started did not.

### What to change when you upgrade

From here a `1.x` release only adds, apart from the parts marked `@beta`, so the last renames are in this one. There are no deprecation aliases. TypeScript names most of them for you; the entries on stored definitions and events are the ones to search for by hand.

**Names are spelled in American English.** This holds wherever the word is part of an export, a member, a property of a layer definition, a token path or a CSS custom property: `colour` is `color`, `catalogue` is `catalog`, `centre` is `center`, `Metres` and `Kilometres` are `Meters` and `Kilometers`, and `serialise` is `serialize`. `EN_GB_CATALOGUE` is `EN_US_CATALOG`, and the default language is `en-US`. Generate a theme stylesheet you made with `createThemeStylesheet` again, because it names the old custom properties.

Before:

```ts
import { createStaticLayerCatalogue, parseColour } from "@mapcairn/sdk";
flyTo(result.centre);
```

After:

```ts
import { createStaticLayerCatalog, parseColor } from "@mapcairn/sdk";
flyTo(result.center);
```

**A layer definition uses the new field names.** Update the definitions your app stores or your server sends: `colour` is `color`, `minzoom` and `maxzoom` are `minZoom` and `maxZoom`, `tolerance` in an `identify` block is `tolerancePx`, and `words` on a heatmap is `labels`.

Before:

```json
{ "colour": "vermillion", "minzoom": 3 }
```

After:

```json
{ "color": "vermillion", "minZoom": 3 }
```

**Search can be absent.** `Services.search` is optional. A host that gives no provider gets no search box and no address lookup, so code that calls it checks first. ([#1847](https://github.com/MapCairn/mapcairn/pull/1847))

Before:

```ts
await services.search.search(query);
```

After:

```ts
await services.search?.search(query);
```

**The command types say what they are.** `PaletteCommand`, `PaletteGroup` and `PaletteSource` are `MapCommand`, `MapCommandGroup` and `MapCommandSource`, and `openPalette()` is `openCommandPalette()`.

Before:

```ts
import type { PaletteSource } from "@mapcairn/sdk";
map.openPalette();
```

After:

```ts
import type { MapCommandSource } from "@mapcairn/sdk";
map.openCommandPalette();
```

**A click on a feature is a click.** `MapFeatureTap` is `MapFeatureClick`, and the element sends `mapcairn-feature-click`. The events of a map handle are in camel case: `viewChange`, `noticeAction` and `featureClick`.

Before:

```ts
map.addEventListener("mapcairn-feature-tap", show);
handle.on("viewchange", save);
```

After:

```ts
map.addEventListener("mapcairn-feature-click", show);
handle.on("viewChange", save);
```

**A quantity names its unit.** A route and its legs have `distanceMeters` and `durationSeconds` in place of `distance` and `duration`, and a shape's area is `areaSquareMeters` in place of `areaMetres`.

Before:

```ts
show(route.distance, route.duration);
```

After:

```ts
show(route.distanceMeters, route.durationSeconds);
```

**A position is called a position.** `latlng` is `position` on `MapClickEvent`, `MapHandleDrag` and `IdentifyTarget`. This is for a map adapter or a layer source of your own; the detail of the element's `mapcairn-click` is the position itself, as before.

Before:

```ts
adapter.on("click", (event) => drop(event.latlng));
```

After:

```ts
adapter.on("click", (event) => drop(event.position));
```

**Three smaller names.** The clipboard port `ClipboardPort` is `ClipboardWriter`, the layer status `"tiles-format"` is `"tiles-wrong-format"`, and the `kind` of an image export that ran out of time is `"timeout"`.

Before:

```ts
if (error.kind === "timed-out") retry();
```

After:

```ts
if (error.kind === "timeout") retry();
```

## 1.0.0-rc.1 (2026-12-23)

### What is new

**The browser's services in one call.** `createBrowserServices`, from `@mapcairn/sdk/browser-services`, builds what a page needs around the map: position, clipboard, files, theme, the page address, stored settings and the layer source. Pass it your map adapter, and any service of your own replaces the one it would build. ([#1847](https://github.com/MapCairn/mapcairn/pull/1847))

**Passing the MapLibre adapter to the element is a stable part of the API.** `createMapLibreMapAdapter` and handing its result to `<mapcairn-map>` are covered by the 1.x promise. ([#1845](https://github.com/MapCairn/mapcairn/pull/1845))

### What got better

- The interface, the packages and the documents are in American English, and dates read "November 21, 2026". Metric is still the default in every language, and imperial units are one choice away in Settings.
- Links people have already shared open as they did. A shapes file exported by an earlier release still opens too, circles included.
- The links in the package READMEs all lead somewhere: the one to Get started did not.

### What to change when you upgrade

From here a `1.x` release only adds, apart from the parts marked `@beta`, so the last renames are in this one. There are no deprecation aliases. TypeScript names most of them for you; the entries on stored definitions and events are the ones to search for by hand.

**Names are spelled in American English.** This holds wherever the word is part of an export, a member, a property of a layer definition, a token path or a CSS custom property: `colour` is `color`, `catalogue` is `catalog`, `centre` is `center`, `Metres` and `Kilometres` are `Meters` and `Kilometers`, and `serialise` is `serialize`. `EN_GB_CATALOGUE` is `EN_US_CATALOG`, and the default language is `en-US`. Generate a theme stylesheet you made with `createThemeStylesheet` again, because it names the old custom properties.

Before:

```ts
import { createStaticLayerCatalogue, parseColour } from "@mapcairn/sdk";
flyTo(result.centre);
```

After:

```ts
import { createStaticLayerCatalog, parseColor } from "@mapcairn/sdk";
flyTo(result.center);
```

**A layer definition uses the new field names.** Update the definitions your app stores or your server sends: `colour` is `color`, `minzoom` and `maxzoom` are `minZoom` and `maxZoom`, `tolerance` in an `identify` block is `tolerancePx`, and `words` on a heatmap is `labels`.

Before:

```json
{ "colour": "vermillion", "minzoom": 3 }
```

After:

```json
{ "color": "vermillion", "minZoom": 3 }
```

**Search can be absent.** `Services.search` is optional. A host that gives no provider gets no search box and no address lookup, so code that calls it checks first. ([#1847](https://github.com/MapCairn/mapcairn/pull/1847))

Before:

```ts
await services.search.search(query);
```

After:

```ts
await services.search?.search(query);
```

**The command types say what they are.** `PaletteCommand`, `PaletteGroup` and `PaletteSource` are `MapCommand`, `MapCommandGroup` and `MapCommandSource`, and `openPalette()` is `openCommandPalette()`.

Before:

```ts
import type { PaletteSource } from "@mapcairn/sdk";
map.openPalette();
```

After:

```ts
import type { MapCommandSource } from "@mapcairn/sdk";
map.openCommandPalette();
```

**A click on a feature is a click.** `MapFeatureTap` is `MapFeatureClick`, and the element sends `mapcairn-feature-click`. The events of a map handle are in camel case: `viewChange`, `noticeAction` and `featureClick`.

Before:

```ts
map.addEventListener("mapcairn-feature-tap", show);
handle.on("viewchange", save);
```

After:

```ts
map.addEventListener("mapcairn-feature-click", show);
handle.on("viewChange", save);
```

**A quantity names its unit.** A route and its legs have `distanceMeters` and `durationSeconds` in place of `distance` and `duration`, and a shape's area is `areaSquareMeters` in place of `areaMetres`.

Before:

```ts
show(route.distance, route.duration);
```

After:

```ts
show(route.distanceMeters, route.durationSeconds);
```

**A position is called a position.** `latlng` is `position` on `MapClickEvent`, `MapHandleDrag` and `IdentifyTarget`. This is for a map adapter or a layer source of your own; the detail of the element's `mapcairn-click` is the position itself, as before.

Before:

```ts
adapter.on("click", (event) => drop(event.latlng));
```

After:

```ts
adapter.on("click", (event) => drop(event.position));
```

**Three smaller names.** The clipboard port `ClipboardPort` is `ClipboardWriter`, the layer status `"tiles-format"` is `"tiles-wrong-format"`, and the `kind` of an image export that ran out of time is `"timeout"`.

Before:

```ts
if (error.kind === "timed-out") retry();
```

After:

```ts
if (error.kind === "timeout") retry();
```

## 0.8.0 (2026-12-18)

### What is new

**IBM Plex Sans, if you want it.** `@mapcairn/theme/fonts.css` (and `@mapcairn/sdk/fonts.css`) declares the Latin and Latin Extended subsets of the typeface the tokens name, with the font files and the licence beside it. It is opt-in: import it and the font loads, leave it out and nothing changes, and the token stylesheet keeps its fallback font. ([#1780](https://github.com/MapCairn/mapcairn/pull/1780))

**Yes-or-no geometry checks.** `geometryIntersects`, `geometryContains` and `geometryWithin` in `@mapcairn/core` answer whether one geometry meets, holds or lies inside another, with the usual Simple Features meanings. You no longer have to intersect two shapes and test for an empty result. ([#1778](https://github.com/MapCairn/mapcairn/pull/1778))

**Vector tile layers report slow and unavailable tiles.** A vector tile layer whose tiles are slow or fail now shows the same per-layer status a raster tile layer does, announced once, and again when it recovers. A vector tile that answers 404 counts as an empty tile, so a sparse tileset is not reported. ([#1777](https://github.com/MapCairn/mapcairn/pull/1777))

**An adapter says what it credits and which URL names it fills.** `MapAdapter` has `credits` and `urlPlaceholders`, both readable before `mount`. The map element builds the adapter it will draw with once, reads them and hands the same adapter to the first draw. ([#1815](https://github.com/MapCairn/mapcairn/pull/1815), [#1818](https://github.com/MapCairn/mapcairn/pull/1818))

### What got better

- Panning and zooming do less work: the MapLibre adapter updates a drawn GeoJSON layer in place when only its data changed, places a layer at its position in the stack instead of moving every layer, moves only the layers that are out of place when the order changes, emits events without copying its handler list, and re-reads the basemap busy state only for source events that can change it. ([#1792](https://github.com/MapCairn/mapcairn/pull/1792), [#1796](https://github.com/MapCairn/mapcairn/pull/1796), [#1797](https://github.com/MapCairn/mapcairn/pull/1797), [#1798](https://github.com/MapCairn/mapcairn/pull/1798), [#1801](https://github.com/MapCairn/mapcairn/pull/1801))
- A globe path computes its great circle once and is placed in fewer passes. ([#1802](https://github.com/MapCairn/mapcairn/pull/1802))
- Number, date and list formatting builds each `Intl` formatter once per locale and reuses it, with the cache bounded, and `withFixedDecimals` copies unchanged JSON text in slices. ([#1804](https://github.com/MapCairn/mapcairn/pull/1804), [#1805](https://github.com/MapCairn/mapcairn/pull/1805), [#1808](https://github.com/MapCairn/mapcairn/pull/1808))
- A sheet drag no longer re-measures the chrome layout on every frame, the command palette is drawn once for each key press, and a drag that is still held when the sheet closes ends cleanly. ([#1806](https://github.com/MapCairn/mapcairn/pull/1806), [#1803](https://github.com/MapCairn/mapcairn/pull/1803), [#1809](https://github.com/MapCairn/mapcairn/pull/1809))
- Four `@turf` dependencies and their tree leave `@mapcairn/core`, which makes installs smaller. ([#1783](https://github.com/MapCairn/mapcairn/pull/1783))
- Three message strings no longer say "imagery", because a vector layer can show them. The keys are unchanged: `describe.tilesSlow` now reads "Still loading. The provider may be slow.", `describe.tilesNoImagery` reads "No data was found for {when}. Try another." and `announce.tilesRecovered` reads "{name}: tiles are showing again." A host that translates these should update its copies. No message key is added or removed.

### What to change when you upgrade

This release removes things that had a second way to be done, and moves engine details out of `@mapcairn/core` and into the adapter. There are no deprecation aliases. Most hosts need only a few of the entries below. No stored format changed.

**An adapter implements the members that were optional.** `MapAdapter.refreshLayer`, `setLayerOrder` and `setLayerOpacity` are required, and so are `closeMeasurement`, `refreshLayer`, `setOverlay` and `clearOverlay` on the map handle and the element. The contract suite `runMapAdapterContract` asks for all of them. ([#1786](https://github.com/MapCairn/mapcairn/pull/1786))

Before:

```ts
adapter.setLayerOpacity?.(id, 0.6);
handle.refreshLayer?.(id);
```

After:

```ts
adapter.setLayerOpacity(id, 0.6);
handle.refreshLayer(id);
```

**An adapter declares its credit.** `MapAdapter` has a required `credits` member, `MAPLIBRE_CREDIT` is removed, and `buildAttribution` and `creditsLine` take the engine credits as an argument. ([#1815](https://github.com/MapCairn/mapcairn/pull/1815))

Before:

```ts
import { buildAttribution } from "@mapcairn/core";
page.setCredits(buildAttribution(basemap));
```

After:

```ts
import { buildAttribution } from "@mapcairn/core";
page.setCredits(buildAttribution(basemap, adapter.credits));
```

**An adapter declares the URL placeholders it fills.** `MapAdapter` has a required `urlPlaceholders` member, `ENGINE_PLACEHOLDERS` is removed, and `createStaticLayerCatalogue` and `validateLayerDefinition` take a required `urlPlaceholders` option in `ValidationOptions`, which a host reads from the adapter it draws with. `fillUrlTemplate` no longer takes a list of names to leave alone; `fillTileUrlTemplate` fills the values it has and leaves the rest for the engine. A control or variable may not use an id the adapter fills. Existing layer definitions keep working with the MapLibre adapter, which declares `z`, `x`, `y` and `bbox-epsg-3857`. ([#1818](https://github.com/MapCairn/mapcairn/pull/1818))

Before:

```ts
createStaticLayerCatalogue(definitions, { decoders, formatters });
```

After:

```ts
createStaticLayerCatalogue(definitions, {
  decoders,
  formatters,
  urlPlaceholders: adapter.urlPlaceholders,
});
```

**Engine zoom helpers leave `@mapcairn/core`.** `ENGINE_ZOOM_OFFSET`, `toEngineZoom` and `toNormalisedZoom` are removed from `@mapcairn/core`. An adapter that needs them writes the offset itself: MapLibre's zoom is the normalised zoom minus one. ([#1786](https://github.com/MapCairn/mapcairn/pull/1786))

Before:

```ts
import { toEngineZoom } from "@mapcairn/core";
const zoom = toEngineZoom(normalised);
```

After:

```ts
const zoom = normalised - 1;
```

**Two small helpers are gone.** `greatCircleMidpoint` is removed; call `greatCircleInterpolate` at one half. The `clampZoom` alias is removed; clamp inline. ([#1813](https://github.com/MapCairn/mapcairn/pull/1813))

Before:

```ts
const middle = greatCircleMidpoint(a, b);
const zoom = clampZoom(value, min, max);
```

After:

```ts
const middle = greatCircleInterpolate(a, b, 0.5);
const zoom = Math.min(max, Math.max(min, value));
```

**The geometry operations nothing used are deleted.** `geometryBuffer`, `geometryUnion`, `geometryIntersect`, `geometrySimplify` and `BufferOptions` are no longer exported from `@mapcairn/core` or `@mapcairn/sdk`. To test whether two shapes meet, use `geometryIntersects`. If you need one of the others, depend on the matching `@turf` package yourself, and note that it differs from the removed helper: distances are in kilometres, not metres, the simplify tolerance is in degrees, it takes GeoJSON features rather than `GeometryInput`, and it throws no `GeometryError`. ([#1783](https://github.com/MapCairn/mapcairn/pull/1783))

Before:

```ts
import { geometryIntersect } from "@mapcairn/core";
const meets = !isEmpty(geometryIntersect(a, b));
```

After:

```ts
import { geometryIntersects } from "@mapcairn/core";
const meets = geometryIntersects(a, b);
```

**`createMessageCatalogue` takes its fallback in the options.** The positional fallback record is removed. A record passed as the third argument is now read as the options and silently ignored, so move it. Leave it out to fall back to the shipped English. ([#1785](https://github.com/MapCairn/mapcairn/pull/1785))

Before:

```ts
createMessageCatalogue("fr", french, EN_GB_CATALOGUE);
```

After:

```ts
createMessageCatalogue("fr", french);
createMessageCatalogue("fr", french, { fallback: myFallback });
```

**`LayerSource.load` resolves to an object.** A `LayerSource` must resolve to `{ features, truncated? }`, not a bare list, and sets `truncated: true` when the server cut its answer at a limit. `readLoadResult` is removed. A plain JavaScript source that still returns an array gets a `LayerError` of kind `invalid`. ([#1785](https://github.com/MapCairn/mapcairn/pull/1785))

Before:

```ts
async load(request) {
  return await fetchFeatures(request);
}
```

After:

```ts
async load(request) {
  return { features: await fetchFeatures(request) };
}
```

**`DevicePreferencesValue.online` is required.** A `DevicePreferences` adapter must report `online` as a boolean, `true` where it has no signal. The contract suite fails an adapter that does not. ([#1785](https://github.com/MapCairn/mapcairn/pull/1785))

Before:

```ts
return { reducedMotion, finePointer, languages };
```

After:

```ts
return { reducedMotion, finePointer, languages, online: true };
```

**`@mapcairn/sdk/map` is removed.** Every name it held is at the root of `@mapcairn/sdk`. ([#1785](https://github.com/MapCairn/mapcairn/pull/1785))

Before:

```ts
import { defineMapCairnElement } from "@mapcairn/sdk/map";
```

After:

```ts
import { defineMapCairnElement } from "@mapcairn/sdk";
```

## 0.7.0 (2026-12-14)

### What to change when you upgrade

This release settles names and shapes before `1.0.0`, so it has many renames and no deprecation aliases. Most hosts need only a few of the entries below. The entries run from `@mapcairn/core` to `@mapcairn/theme` to `@mapcairn/map`.

**Layers in a link draw in the order of the link.** The order of `#layers=` is now the drawing order, bottom first. Before, the adapter stacked layers by kind (tiles, vector tiles, polygons and lines, heatmaps, points) whatever the link said. Old links still open; only their stacking can differ. The route line and a page's overlays now draw above every data layer. An adapter can implement the new optional `MapAdapter.setLayerOrder`, and the contract suite asks for it. #1711

Before:

```text
#layers=quakes,imagery   (imagery drawn below quakes, whatever the order)
```

After:

```text
#layers=quakes,imagery   (imagery drawn above quakes)
#layers=imagery,quakes   (quakes drawn above imagery, as before)
```

**Opacity is set for a layer of any kind.** The `opacity` control now applies to feed, area, line and vector tile layers as well as tile layers and heatmaps. `MapTileOverlay.opacity` and `MapHeatmapStyle.opacity` are removed in favour of the optional `MapAdapter.setLayerOpacity`. The fake adapter's `DrawnLayer` no longer carries `opacity` for a tile layer: read it with `opacityOf(id)`. A third-party contract harness must add the new required `controls.layerOpacity(id)` to `MapAdapterControls`, and an adapter under the suite must implement `setLayerOpacity`. #1715

Before:

```ts
adapter.setTileLayer(id, { ...overlay, opacity: 0.6 });
adapter.setHeatmapLayer(id, { ...style, opacity: 0.8 });
```

After:

```ts
adapter.setTileLayer(id, overlay);
adapter.setHeatmapLayer(id, style);
adapter.setLayerOpacity?.(id, 0.6);
```

**Port errors and results say `kind`.** `kind` is the one discriminator everywhere. `MapEngineError.reason` is gone (a `MapImageExportError` is still a `MapEngineError`, with a `kind` of `invalid`, `too-large` or `timed-out`). `ClipboardResult` and `FileSaveResult` fail as `{ ok: false, kind }`, and a refused `ShapeImport` carries `kind` in place of `refusal`. `LocationProvider.supportsWatch` is removed (a provider that can watch has a `watch`), and `FakeLocationProvider` takes `{ watch: false }` in place of `{ supportsWatch: false }`. `RoutingProvider.reachableArea` is optional, so call it as `reachableArea?.(...)`; a provider that finds routes only may leave it out, and `FakeRoutingProvider` takes `{ reachableArea: false }`. Every port error class now takes a last argument `{ cause? }`. Type names such as `ShapeImportRefusal` are unchanged, and so are the message keys apart from the one rename listed under message keys below. #1709, #1652

Before:

```ts
if (error.reason === "webgl-unavailable") { /* ... */ }
if (provider.supportsWatch) { provider.watch?.(handlers, { signal }); }
const result = await clipboard.writeText(text);
if (!result.ok) { report(result.reason); }
const imported = parseShapeFile(text);
if (!imported.ok) { report(imported.refusal); }
await routing.reachableArea({ origin, minutes, mode });
```

After:

```ts
if (error.kind === "webgl-unavailable") { /* ... */ }
if (provider.watch !== undefined) { provider.watch(handlers, { signal }); }
const result = await clipboard.writeText(text);
if (!result.ok) { report(result.kind); }
const imported = parseShapeFile(text);
if (!imported.ok) { report(imported.kind); }
await routing.reachableArea?.({ origin, minutes, mode });
```

A host with its own `ClipboardPort`, `FileSaver` or `LocationProvider` returns `kind` and drops `supportsWatch`. To catch a failed image export, use `error instanceof MapImageExportError`.

**Renamed geometry helpers and failure types, and a smaller public surface.** `buffer`, `union`, `intersect`, `difference`, `simplify` and `centroid` take the `geometry` prefix that `geometryArea` and `geometryLength` already had. `ClipboardFailureReason` and `FileSaveFailureReason` are now `ClipboardFailureKind` and `FileSaveFailureKind`. `MAX_CSV_CELL_CHARACTERS` and `MessageValue` are no longer exported (write `string | number | Date | readonly string[]` where you need the latter). 173 exports of `@mapcairn/core` are now tagged `@internal`: they are still exported, but unsupported and free to change in any release, and the audit found no adopter need for them. The names are the tag changes in the [core API report](https://github.com/MapCairn/mapcairn/blob/main/packages/core/api/index.api.md); if you rely on one, say so in an issue. #1731

Before:

```ts
import { buffer, union, intersect, difference, simplify, centroid } from "@mapcairn/sdk";
import type { ClipboardFailureReason, FileSaveFailureReason } from "@mapcairn/sdk";
```

After:

```ts
import {
  geometryBuffer,
  geometryUnion,
  geometryIntersect,
  geometryDifference,
  geometrySimplify,
  geometryCentroid,
} from "@mapcairn/sdk";
import type { ClipboardFailureKind, FileSaveFailureKind } from "@mapcairn/sdk";
```

**Message keys for the reference site are gone.** 143 keys left `MessageKey`, `SdkMessageKey`, `EN_GB_CATALOGUE` and a language pack's `messages`, because no SDK package looks them up. `HostMessageKey` is removed and `SdkMessageKey` now equals `MessageKey`. The removed keys are the reference site's own words (every `layer.*` key, every `privacy.*` key, `host.about.heading`, `host.about.text`, `host.about.link`, `host.about.product`, `host.notes.privacy`, `host.notes.pinLookup`, `host.notes.routing`, `host.credits.fixTheMap`, `host.credits.about`, `host.title.map`, `host.map.summary`, `host.map.noScript`, `palette.site.source`, `palette.site.sourceDetail`, `ui.skipToMap`, `app.reload`, `app.loadingMap`, `app.error.notFound.*`, `app.error.unexpected.*` and `app.banner.engineStopped`) and four keys nothing used: `tools.pin.close`, `tools.search.unavailable`, `layers.card.close` and `layers.choices.close`. One key is renamed: `error.routing.rateLimited` is now `error.routing.rate-limited`. A language pack should drop the removed keys and rename that one. #1658, #1652

Before:

```ts
const layer = { id: "quakes", name: "layer.earthquakes.name" }; // a shipped key
const text = t("privacy.title", {});
const pack: LanguagePack = {
  tag: "fr",
  label: "Français",
  messages: { ...frenchSdkText, "error.routing.rateLimited": "Service occupé." },
};
```

After:

```ts
// Your own words: a HostText with your own key and the English text.
const layer = { id: "quakes", name: { key: "quakes.name", text: "Earthquakes" } };
// Text for the map element is plain text, or a key the SDK still has.
const text = "Privacy policy";
const pack: LanguagePack = {
  tag: "fr",
  label: "Français",
  messages: { ...frenchSdkText, "error.routing.rate-limited": "Service occupé." },
};
```

**One attribution type.** `BasemapAttributionEntry` and `LayerAttribution` are replaced by `AttributionEntry`, which is `{ text, href? }`. A data layer's credit link is `href`, as a basemap's already was, and `RoutingCredit.url` is now `href` too. `validateLayerDefinition` refuses a definition that still says `url` inside `attribution`, with `attribution[0].url: renamed to href`. Only the type catches the routing-credit rename: a provider written in plain JavaScript that still says `url` gets no link, and nothing warns at run time. #1666

Before:

```ts
import type { LayerAttribution } from "@mapcairn/core";

const layerCredit: LayerAttribution = { text: "Example provider", url: "https://example.org/" };
const credits: RoutingCredit[] = [{ text: "Routing by Example", url: "https://example.org/terms" }];
```

After:

```ts
import type { AttributionEntry } from "@mapcairn/core";

const layerCredit: AttributionEntry = { text: "Example provider", href: "https://example.org/" };
const credits: RoutingCredit[] = [{ text: "Routing by Example", href: "https://example.org/terms" }];
```

**Members that script a fake are `@beta`.** The members that only script or record a fake (such as `FakeSearchProvider.setResults`, `FakeLayerSource.hold` and `FakeClipboard.attempts`) and the types `HeldCall`, `HeldReachableAreaCall`, `HeldRouteCall`, `HeldSearchCall`, `HeldSuggestCall`, `RecordedLayerRequest`, `RecordedReverseCall`, `RecordedSearchCall`, `RecordedSuggestCall` and `MessageCatalogueCall` are tagged `@beta`, and so are `DrawnLayer` and `HandlePointer`. They may change in a `1.x` minor release, with the change named in the release notes. Nothing is removed or renamed, so no code changes to keep compiling. A host that scripts a fake in its own tests should pin the `@mapcairn` packages as far as the minor version. #1745, #1731

Before:

```ts
const fakes = createFakeServices().fakes;
fakes.search.setResults("cairn", results); // stable
```

After:

```ts
const fakes = createFakeServices().fakes;
fakes.search.setResults("cairn", results); // @beta: pin "~x.y.z" and read the release notes
```

**Token groups and helpers renamed.** `tokens.color` is `tokens.colour` and `tokens.z` is `tokens.layer`, with the same change to the group keys in `@mapcairn/theme/tokens.json`. The `focusRing` export is `focusRingStyle` (the colour roles `focusRing` and `focusRingInner` keep their names). `resolveAccent` takes `{ explicit, themes }`; in plain JavaScript the old positional arguments are ignored without an error, so a call that passed them silently falls back to the defaults. `ThemeName` and `ZLayerName` are no longer members of `tokenValues`: import them from `@mapcairn/theme`. `tokenValues`, `ThemeOverride.fontFamily`, `ThemeOverride.shape` and `MapLibreMapAdapterOptions` (in `@mapcairn/adapter-maplibre`) are `@beta`, with no code change. The generated CSS is unchanged apart from the custom property names in the next entry. #1713, #1659

Before:

```ts
import { tokens, focusRing, resolveAccent, tokenValues } from "@mapcairn/theme";

const surface = tokens.color.surface;
const popover = tokens.z.popover;
const outline = focusRing;
const accent = resolveAccent(value, explicit, themes);
type Name = tokenValues.ThemeName;
```

After:

```ts
import { tokens, focusRingStyle, resolveAccent, type ThemeName } from "@mapcairn/theme";

const surface = tokens.colour.surface;
const popover = tokens.layer.popover;
const outline = focusRingStyle;
const accent = resolveAccent(value, { explicit, themes });
type Name = ThemeName;
```

**Token custom properties have stable names.** The properties in `tokens.css` were named by a build counter, such as `--rogqo00`. They are now `--mapcairn-` followed by the token's path, such as `--mapcairn-colour-accent`. A theme stylesheet generated before this release names properties that no longer exist, so it silently stops applying. Generate it again with `createThemeStylesheet`; nothing else changes, and a stylesheet generated from now on keeps applying through `1.x`. The names stay private, so `createThemeStylesheet` is the only supported way to write one. #1717

Before:

```css
/* generated by createThemeStylesheet on 0.6.0 */
.brand {
  --rogqo04: #0b5c3a;
}
```

After:

```css
/* generated again by createThemeStylesheet on this release */
.brand {
  --mapcairn-colour-accent: #0b5c3a;
}
```

**The `Mount*` types take the element's name.** The names follow the element, because the map route has no public mount. They are also exported by `@mapcairn/sdk` and `@mapcairn/sdk/browser`. The `name` of the error a `mapcairn-error` event carries changes from `"MountMapError"` to `"MapCairnError"`. `mountMapCairn`, which was `@internal`, is now `mountMapCairnWith`. #1653

Before:

```ts
import type { MountAbout, MountNotes, MountLink, MountLanguage, MountEngineNotice, MountMapError, MountMapErrorKind } from "@mapcairn/map";

if (error.name === "MountMapError") { /* ... */ }
```

After:

```ts
import type { MapCairnAbout, MapCairnNotes, MapCairnLink, MapCairnLanguage, MapCairnEngineNotice, MapCairnError, MapCairnErrorKind } from "@mapcairn/map";

if (error.name === "MapCairnError") { /* ... */ }
```

**The element has reflected properties and an event.** `MapCairnMapElement` gains `basemap`, `theme`, `label`, `language` and `tools`, and `MapCairnMapEventMap` gains `mapcairn-ready`. A host that implements or mocks either type must add the new members. A framework declaration copied from the earlier Solid, Astro or Qwik samples must switch from `keyof MapCairnMapElement` to `MapCairnMapPropertyName`: until then the old Solid declaration refuses the attributes `basemap`, `theme`, `label`, `language` and `tools`, and the old Astro and Qwik declarations drop all five from their types. #1754

Before:

```ts
const element: MapCairnMapElement = { /* every member as it was */ };

// Solid
[Name in keyof MapCairnMapProps as Name extends keyof MapCairnMapElement ? `prop:${Name}` : Name]: MapCairnMapProps[Name];
// Astro and Qwik
Omit<MapCairnMapProps, keyof MapCairnMapElement>
```

After:

```ts
const element: MapCairnMapElement = {
  /* every member as it was */
  basemap: undefined,
  theme: undefined,
  label: undefined,
  language: undefined,
  tools: undefined,
};

// Solid
[Name in keyof MapCairnMapProps as Name extends MapCairnMapPropertyName ? `prop:${Name}` : Name]: MapCairnMapProps[Name];
// Astro and Qwik
Omit<MapCairnMapProps, MapCairnMapPropertyName>
```

**Two behaviours of the element changed.** Removing the `theme` attribute from an element of `@mapcairn/map` now returns the settings to `system`; before, it wrote nothing and the settings kept their value. `MapDefaults.themeWhenRemoved` is removed. `@mapcairn/sdk/browser` no longer adds `mapcairn-map` to `HTMLElementTagNameMap`, so declare the tag yourself if you want it typed. #1712

Before:

```ts
map.removeAttribute("theme"); // the settings kept their value

import "@mapcairn/sdk/browser";
document.querySelector("mapcairn-map"); // MapCairnMapElement | null
```

After:

```ts
map.removeAttribute("theme"); // the settings return to "system"
// To keep a value, write it: map.setAttribute("theme", "dark")

import type { MapCairnMapElement } from "@mapcairn/sdk/browser";

declare global {
  interface HTMLElementTagNameMap {
    "mapcairn-map": MapCairnMapElement;
  }
}
```

**The stylesheet's cascade layer is named `mapcairn`.** `@mapcairn/map/styles.css` (and so `@mapcairn/sdk/styles.css`) now has one layer with the fixed name `mapcairn`, in place of a generated name, and an element that carries `data-mapcairn` is `display: block` under any tag name. A statement that ordered the old generated name now declares an extra, empty layer of that name. An app layer that is already called `mapcairn` merges with the SDK's. A `display` rule for the map element in a layer ordered before `mapcairn` loses to the layer's block rule, so put it in no layer or in a later one. In `browser.css` pages, `hidden` now hides `mapcairn-map`. #1710

Before:

```css
/* ordered by the generated layer name */
@layer reset, base, mapcairn-generated-name;
```

After:

```css
@layer reset, mapcairn;

/* a display rule for the element goes in no layer, or in a layer after mapcairn */
mapcairn-map {
  display: grid;
}
```

### What is new

- **Draw a layer in any order you like.** The Layers section has an Order on the map list while two or more layers are on, with Move up and Move down buttons for each, and the map key follows it. A move is announced once. The new keys are `layers.order.title`, `layers.order.up`, `layers.order.down` and `layers.order.moved`. #1732
- **Opacity for every kind of layer.** A feed, area, line or vector tile layer can declare an `opacity` control and be drawn see-through. The optional adapter call is `MapAdapter.setLayerOpacity`, and the fake adapter has `opacityOf(id)`. #1715
- **Attach credentials for a host behind a login.** `requestInit(request: { url })` returns `{ headers?, credentials? }` for each request. It is an option of `createMapLibreMapAdapter` (tiles, styles, sprites, glyphs and image export) and of the host adapters for layers, search, suggestions and routing that the guides tell you to copy. `mountMap` in `@mapcairn/sdk/browser` takes it too. The types `RequestHook`, `RequestHookInit` and `RequestHookRequest` are exported from `@mapcairn/core` and `@mapcairn/sdk/browser`, and `resolveRequestHook` from `@mapcairn/core`, for an adapter you write or copy. A hook that throws fails as `network` with a fixed message, and nothing it returns reaches a URL, a shared link, storage or an error report. The `<mapcairn-map>` element takes no hook. #1668, #1694, #1744
- **Cancel a layer load when the map goes.** The `layers` option takes a function that is given `{ signal }`, which fires when the map is destroyed. `LayersLoader` and `LayersLoadContext` are new exports. A function with no parameter still works, so nothing needs to change. #1660
- **Read the element from script and listen for `mapcairn-ready`.** `basemap`, `theme`, `label`, `language` and `tools` are element properties that reflect to their attributes, and `tools` takes an array or the attribute's text, so a framework that sets properties (React 19) works. `mapcairn-ready` bubbles, is composed and is sent once for each map when it is ready. #1754
- **Select a feature from its card.** The open feature card of a feed layer has a Select toggle when the host gave the map a selection store. The new key is `layers.card.select`. #1716
- **List more links in Help.** `about.links` takes a list of `{ href, label }` for further pages of your own, drawn in Help after `homeLink`. A bad address is refused at mount with an error that names the property. #1678
- **Translate only what you override.** `createMessageCatalogue(language, catalogue, options)` takes `options.fallback`, which may hold only some keys, and a key missing from both resolves to the SDK's English text, so a new release's keys no longer break compiling. The earlier positional form still works. #1654

### What got better

- **The chrome sizes itself from the map's box.** In a short map box on a tall page, such as an embed, the draw toolbar and the search results no longer clip, the short-box and landscape rules apply, and a side panel is no longer chosen for a box too narrow to hold it with the end stack. #1734
- **Tab order follows the picture.** In the panel layout Tab goes search, bar, sheet, end stack, map, key, readout, toolbar, credits. In the sheet layout it ends at the bar. #1736
- **The end stack gives way instead of showing a sliver.** In a short box with the Draw toolbar open, the zoom and locate buttons step aside when there is less room than one control. #1747
- **Credits fit short boxes.** The credits popover stays below the bar beside the end stack, says when it scrolls, and its links and the credits button are 44 px targets. #1762, #1748, #1733
- **The open map key stays small.** It is held to half the map above the bottom row, so six keys no longer fill a phone screen. #1758
- **The Layers section is easier to read.** Groups sit under a hairline with room above, a layer that is on shows a short status with one Details disclosure, a group's button says Turn off with a count (the new key is `layers.turnOff.groupShort`), and the cue that more is below no longer lies over row text. #1737, #1749
- **Spacing and alignment are tidied** in sheets and the Directions panel. #1750
- **Search results are as wide as the search pill on a phone,** and the draw toolbar lines up with the phone layout. #1738
- **The search keeps your place.** A slower suggestion answer no longer drops the highlighted option when the place is still in the list. #1661
- **Messages are not lost behind the command palette.** A polite announcement sent while the palette is open is spoken when it closes. #1670
- **Dark theme chrome has an edge.** In the dark theme the search pill, bar, panel, sheet and Draw toolbar have a pale 1px border and no longer blend into a dark basemap. #1746

## 0.6.0 (2026-12-11)

### What is new

- **Pick what the server-rendered skeleton draws.** `chromeSkeletonHtml` in `@mapcairn/map` now takes `tools`, the same list the `<mapcairn-map>` element takes, and draws exactly the parts that list names. A map with no Layers or Settings gets a bar without them. The skeleton also places Commands the way the mounted map does. #1610
- **Use the selection store the SDK ships.** `createMemoryFeatureSelection` in `@mapcairn/core` makes an in-memory `FeatureSelection`, with an optional `limit`. The selection port (`FeatureSelection`, `DEFAULT_SELECTION_LIMIT`, `Services.selection`) is no longer `@beta`. #1606
- **Say a layer was cut short.** A `LayerSource.load` can now resolve to `{ features, truncated? }` as well as a plain list. `truncated: true` means more features exist than were returned, and a query layer then tells people to zoom in. `readLoadResult` reads either shape for code that calls `load` itself. A source that returns a list needs no change. #1625
- **One error family for every port.** `ServiceError` is the base of `SearchError`, `LayerError`, `RoutingError` and `FeatureQueryError`. It carries a `kind` and, when an answer came, the HTTP `status`. `RequestFailureKind` names the five kinds a request can fail with (`network`, `unauthorised`, `rate-limited`, `server`, `invalid`). `failureKindForStatus(status)` turns a status into a kind, and `isRequestFailureKind` checks one. `ServiceError`, `failureKindForStatus` and `RequestFailureKind` are also exported from `@mapcairn/sdk/browser`. A host whose data sits behind a login can now say "access was refused" or "the provider had a problem" instead of "check your connection". #1615
- **Documentation.** The documentation site can be read by a coding agent through a read-only endpoint at `docs.mapcairn.org/mcp`. There is a new guide on serving a database table as a layer, and a guide on using the public search, routing and tile services responsibly. #1616, #1614, #1591

### What got better

- **The canonical domain is `mapcairn.org`.** The site is `mapcairn.org`, the documentation is `docs.mapcairn.org` and the workbench is `storybook.mapcairn.org`. The old `.com` addresses redirect to the same page. Links in the READMEs and guides use the new addresses. #1632
- **A smaller public surface for 1.0.0.** Names that only the interface or the adapter use are now marked `@internal`, and the map adapter port is marked `@beta`. See the upgrade section. #1609
- **The Settings sheet reads once.** The sheet is titled "Settings", and the settings inside it no longer repeat the word as a heading. Help keeps its own heading. #1581
- **Search failures say what happened.** A search with no answer, a refusal, a busy service and a service fault each have their own words, and so do layer loads and routes. Routing offers Try again for every kind except `no-route`, `invalid` and `unsupported`. #1615
- **Provider feature ids stay as the provider wrote them.** A feature whose provider id is unique keeps it through every load, and an id the SDK makes can no longer equal a provider's. A feature with no id used to be named by its position, so it could collide with another feature whose own id was `0`. #1625
- **One word for one message.** Texts that said the same thing now share one message key, so a translator words each message once. #1607
- **The cairn mark is back.** The project's previous mark is restored on the site, the icons and the share images. #1579
- **The Mastodon link is gone from the product page footer.** #1621

### What to change when you upgrade

**English only: the Afrikaans pack is gone**

The SDK and the reference site support English (British) only. `AFRIKAANS`, `@mapcairn/core/languages/af` and `@mapcairn/sdk/languages/af` are removed. The language mechanism stays: `LanguagePack`, the `languages` option and `checkMessageCatalogue` work as before, so a host can supply its own language. The "Add a language" guide has a typed starting template. #1628

Before:

```ts
import { AFRIKAANS } from "@mapcairn/sdk/languages/af";

mountMap(element, { languages: [AFRIKAANS], language: "af" });
```

After:

```ts
import { type LanguagePack } from "@mapcairn/sdk";

const AFRIKAANS: LanguagePack = {
  tag: "af",
  label: "Afrikaans",
  messages: /* your text for each key */,
};

mountMap(element, { languages: [AFRIKAANS], language: "af" });
```

A host that adds no language gets English. A stored `af` choice in the settings port resolves to English. The reference site no longer shows a Language field. No stored format changed: the settings port still keeps the same `language` value, a tag or `null`, and a tag the host does not offer is ignored.

**Error kinds are rebuilt on one set**

`SearchErrorKind` loses `failed` and `offline`. No answer is now `network`, an unreadable answer is `invalid`, and whether the device is offline is read from `DevicePreferences`. `SearchErrorKind`, `CatalogueFailure`, `LayerErrorKind`, `RoutingErrorKind` and `FeatureQueryErrorKind` are rebuilt on `RequestFailureKind`, so a `switch` over one needs a `default` branch: a later `1.x` may add a kind. `SearchError`, `LayerError`, `RoutingError` and `FeatureQueryError` now extend `ServiceError`; their constructors still take `(kind, message?)`, with an optional third argument `{ status, cause }`. #1615

Before:

```ts
// a search provider
throw new SearchError(navigator.onLine ? "failed" : "offline");
if (!response.ok) throw new SearchError("failed");

// a layer source
if (!response.ok) throw new LayerError("network");

// reading a kind
switch (error.kind) {
  case "offline": return "You are offline.";
  case "rate-limited": return "Wait a moment.";
  case "failed": return "Search failed.";
}
```

After:

```ts
// a search provider
throw new SearchError("network");
if (!response.ok) {
  throw new SearchError(failureKindForStatus(response.status), undefined, {
    status: response.status,
  });
}

// a layer source
if (!response.ok) {
  throw new LayerError(failureKindForStatus(response.status), undefined, {
    status: response.status,
  });
}

// reading a kind
switch (error.kind) {
  case "network": return "Not reachable.";
  case "unauthorised": return "Access was refused.";
  case "rate-limited": return "Wait a moment.";
  case "server": return "The service had a problem.";
  default: return "Search failed."; // `invalid`, and any kind a later 1.x adds
}
```

More that follows from it:

The contract suites now require all five request kinds, so a host adapter's controls must script each one (`willFail`, `failWith`, `failIdentifyWith`). `FakeLayerSource.fail` takes any of them.

A runtime catalogue's loader reports why it failed by rejecting with a `ServiceError`. Any other rejection counts as `network`.

An error a port rejects with that is not its own class, such as the `TypeError` a failed `fetch` throws, counts as `network`. A layer load used to count it as `invalid`.

The reference search providers no longer take an `isOnline` option, and neither does the embed example's.

**Feature ids and the load result**

A provider's `id` is kept exactly as the provider gave it, as long as it is unique in that answer. Every id the SDK makes now starts with `~`: a feature with no usable id becomes `~<position>`, a different feature that repeats an id (inside one answer, or when two answers join across the antimeridian) becomes `~<n>~<id>`, and a provider id that itself starts with `~` gains one more `~`. The `id#n` form is gone. A host that stored or compared ids it read from a load must expect the new forms. #1625

Before:

```ts
"0"; // a feature with no id, which another feature's own id 0 could equal
"a#1"; // a different feature that shared the id "a"

const features = await source.load(request);
```

After:

```ts
"~0"; // a feature with no id
"~1~a"; // a different feature that shared the id "a"
"~~x"; // a provider id "~x", kept stable

import { readLoadResult } from "@mapcairn/core";
const { features, truncated } = readLoadResult(await source.load(request));
```

A `LayerSource` of your own needs no change. Only code that calls `load` itself and expects a list must read the result with `readLoadResult`.

**The skeleton takes a tools list**

`ChromeSkeletonOptions` gains `tools?: readonly MapTool[]`, and the three booleans `directions`, `draw` and `commands` are removed. With no `tools` the skeleton now draws no tool, as the element does with no `tools`: zoom and the credits only. It used to draw the search pill, Layers, Settings and Locate me. A page that relied on that default passes the list it gives the element. #1610

Before:

```ts
chromeSkeletonHtml({ copy, directions: true, draw: false, commands: true });
chromeSkeletonHtml({ copy }); // search pill, Layers, Settings and Locate me
```

After:

```ts
chromeSkeletonHtml({ copy, tools: ["search", "layers", "settings", "locate"] });
chromeSkeletonHtml({ copy }); // no tool: zoom and the credits only
```

**Fewer public names, and the map adapter port is beta**

Three exports are removed because nothing read them: `SHEET_SECTIONS`, `FOCUS_TARGETS` and `SURFACE_KINDS`. About 200 other `@mapcairn/core` exports, and `TILE_LAYER_SLOW_MS` in `@mapcairn/adapter-maplibre`, are now tagged `@internal`. They still exist and still work, but they can change or go in any release and are outside the `1.x` promise. The families are the `announce*` and `describe*` message builders, surface state and sheet snapping, layout helpers, map keyboard actions, the drawing reducer, geometry, import and export helpers, and the `SAMPLE_*` layers except `SAMPLE_FEED_LAYER`. A host that used one should write its own copy. The drawing exports a host most plausibly used are `shapesToGeoJson`, `shapesToGeoJsonText`, `shapesToCsv`, `shapesToWkt`, `exportableShapes`, `shapeGeometry`, `distanceMetres`, `destinationPoint`, `circleRing`, `circleArea`, `circleCircumference`, `measureShape` and `validateShape`. #1609

The map adapter port is now `@beta`: `MapAdapter`, `MapAdapterFactory`, the `Map*` types its methods take, `FakeMapAdapter`, `createFakeMapAdapterFactory`, `Services.createMapAdapter`, `runMapAdapterContract`, `planRequestedImage` and `createMapLibreMapAdapter` among them. A host that builds on it should pin the `@mapcairn` packages as far as the minor. `MapProjection`, `MapFeatureHit`, `MapFeatureTap`, `MapEvents` and `MapClickEvent` stay public.

Before:

```ts
import { shapesToGeoJson, SHEET_SECTIONS } from "@mapcairn/core";
```

After:

```ts
import { shapesToGeoJson } from "@mapcairn/core"; // now @internal: unsupported
const SHEET_SECTIONS = ["basemap", "pin", "settings", "help", "layers", "shapes"];
```

**One name for each concept on the browser route**

`@mapcairn/sdk/browser` now uses the names `@mapcairn/map` uses. The old names are removed: `MountMapOptions` is `MapCairnOptions`, `MapEvents` is `MapHandleEvents`, `MountServices` is `MapCairnProviders`, and `defineMapElement` is `defineMapCairnElement`. Code that imports an old name, or augments one of the removed interfaces, stops compiling until it uses the new name. Nothing changes at run time. `@mapcairn/map` exports the same names as before. #1611

Before:

```ts
import { defineMapElement, mountMap, type MountMapOptions } from "@mapcairn/sdk/browser";
```

After:

```ts
import { defineMapCairnElement, mountMap, type MapCairnOptions } from "@mapcairn/sdk/browser";
```

**Message keys removed, changed and added**

A host catalogue that sets a removed key must set the kept key instead. #1607, #1581, #1615

Removed keys:

| Removed key              | Use instead                                        |
| ------------------------ | -------------------------------------------------- |
| `panels.export.error`    | `announce.imageFailed`                             |
| `tools.pin.lookupFailed` | `announce.addressError`                            |
| `tools.directions.full`  | `announce.stopLimit`                               |
| `tools.draw.shapesLabel` | `panels.shapes.title`                              |
| `palette.site.about`     | `host.credits.about`                               |
| `panels.basemap.title`   | `panels.basemap.groupLabel` (the key was not used) |
| `settings.title`         | `app.sheetTitle.settings`                          |
| `error.search.failed`    | `error.search.invalid` takes its words             |

For each of the first six, the English text of the two keys was the same, so the text people see does not change. A host that gave the two keys different text now gets one text.

Changed value: `app.sheetTitle.settings` was "Settings and help" and is now "Settings". A host that translated it as "... and help" should shorten it.

Before:

```ts
messages: { "panels.export.error": "Kon nie stoor nie" }
```

After:

```ts
messages: { "announce.imageFailed": "Kon nie stoor nie" }
```

New keys for translators (with the English text):

| Key                                    | English                                                  |
| -------------------------------------- | -------------------------------------------------------- |
| `error.search.network`                 | Search service not reachable. Check your connection.     |
| `error.search.unauthorised`            | Access to search was refused.                            |
| `error.search.server`                  | Search had a problem. Try later.                         |
| `error.search.invalid`                 | Search failed. Try again.                                |
| `error.routing.unauthorised`           | Access to the routing service was refused.               |
| `error.routing.server`                 | Routing service had a problem. Try later.                |
| `announce.layerUnauthorised`           | {name} could not load: access was refused.               |
| `announce.layerServerFailed`           | {name} could not load: the provider had a problem.       |
| `announce.layerRateLimited`            | {name} could not load: too many requests. Wait a moment. |
| `layers.status.loadFailedUnauthorised` | Could not load: access was refused.                      |
| `layers.status.loadFailedServer`       | Could not load: the provider had a problem.              |
| `layers.status.loadFailedRateLimited`  | Could not load: too many requests. Wait a moment.        |

That is twelve new keys. `error.search.invalid` is new as a key but takes the wording `error.search.failed` had.

The privacy text of the reference site also changed (the documentation endpoint, the new domain, and the removal of the browser-assistant tools). A host that copied that text should read `PRIVACY.md` again.

## 0.5.0 (2026-12-10)

The interface is redesigned: a labelled bar of tools, one Draw tool that also measures, a command palette and a native language select, all in `<mapcairn-map>`. The design system gains colour roles for what the map draws, a dark-theme accent split and a design tokens file. This release has breaking changes, so read "What to change when you upgrade" before you update.

### What is new

**A redesigned interface.** Layers, Directions, Draw, Settings and Commands sit in a labelled bar named "Main tools" instead of icon-only buttons in the end stack. The Layers sheet lists layers first, then Map style (basemaps and Map shape), and a layer's controls, key and downloads fold into a "Details" disclosure. A tapped feature or the dropped pin replaces the panel's content under its own title, with Back to return. The bar sits in the search pill with Commands when the map has the `search` tool, so it takes one row on a phone. ([#1366](https://github.com/MapCairn/mapcairn/pull/1366), [#1358](https://github.com/MapCairn/mapcairn/pull/1358), [#1485](https://github.com/MapCairn/mapcairn/pull/1485))

**Drawing and measuring in one tool.** Draw opens on Line and offers Line, Area, Circle and Point, and shows the length or area as a person draws. Add point, Undo and Shapes are labelled buttons, and Undo, Redo and Delete shape say why they are disabled. `showMeasurement` drives the Draw session, and the new optional `closeMeasurement()` on the handle and the element closes Draw as its toolbar does. ([#1361](https://github.com/MapCairn/mapcairn/pull/1361), [#1516](https://github.com/MapCairn/mapcairn/pull/1516), [#1501](https://github.com/MapCairn/mapcairn/pull/1501))

**A command palette.** The `"commands"` tool adds a Commands button, and Meta+K on macOS or Ctrl+K elsewhere opens a palette that finds commands as a person types. `registerCommands(source)` adds your own and returns a function that removes them, `openPalette()` opens it from your own control, and the palette lists layers, the tools, a Search row and each finished drawn shape. Embedded maps listen for the shortcut from inside the map only. ([#1378](https://github.com/MapCairn/mapcairn/pull/1378), [#1379](https://github.com/MapCairn/mapcairn/pull/1379), [#1406](https://github.com/MapCairn/mapcairn/pull/1406), [#1412](https://github.com/MapCairn/mapcairn/pull/1412))

**A native language select.** Settings now starts with a `<select>` for the language, shown when more than one language is offered. Automatic names the language it resolves to, and a change is announced once. Each language is a `LanguagePack`, and Afrikaans ships in the SDK as `@mapcairn/core/languages/af` and `@mapcairn/sdk/languages/af`, so a page imports only the languages it wants. ([#1419](https://github.com/MapCairn/mapcairn/pull/1419), [#1416](https://github.com/MapCairn/mapcairn/pull/1416))

**A design system for what the map draws.** `@mapcairn/theme` adds colour roles for the map: a magenta ink for drawn shapes (`mapDrawLine`, `mapDrawFill`), an amber ink for measurement, the accent's blue for selection (`mapSelection`, `mapSelectionFill`) and for the route (`mapRoute`, `mapRouteCasing`). They keep fixed values so they read over every basemap, and they do not follow a host's accent. The dark theme splits the accent: `accentFill` is a stronger blue for filled controls and `selectedRow` a deeper blue for the selected row. In light they equal `accent` and `accentTint`, and in dark both follow a host's accent through a derived pair. All of the new roles are `@beta`. Selection is shown by shape as well as colour: a dashed outline and a check badge. ([#1561](https://github.com/MapCairn/mapcairn/pull/1561), [#1571](https://github.com/MapCairn/mapcairn/pull/1571), [#1572](https://github.com/MapCairn/mapcairn/pull/1572), [#1573](https://github.com/MapCairn/mapcairn/pull/1573), [#1574](https://github.com/MapCairn/mapcairn/pull/1574))

**Design tokens as a file.** `@mapcairn/theme/tokens.json` holds the tokens in the Design Tokens Community Group format (light, dark and global sets), so a design tool or a build script can start from the system. Each colour carries its measured contrast. A check fails the build when the file drifts from the package. ([#1559](https://github.com/MapCairn/mapcairn/pull/1559))

**No vanilla-extract package to install.** `@mapcairn/map` bundles the one helper it needed (`createRuntimeFn`), so an app no longer installs `@vanilla-extract/css` or `@vanilla-extract/recipes`. ([#1546](https://github.com/MapCairn/mapcairn/pull/1546))

**More from the handle and the adapter.** `refreshLayer(id)` loads one layer again, and `setOverlay(id, { geometries })` and `clearOverlay(id)` draw a temporary shape overlay that is not a layer (all `@beta` and optional). `MapImageOptions` can draw a `title`, a `scaleBar` and a `legend` into an exported image. ([#1513](https://github.com/MapCairn/mapcairn/pull/1513), [#1512](https://github.com/MapCairn/mapcairn/pull/1512))

**A new mark and a workbench.** MapCairn has a new cairn mark and the tagline "Mark the way." on the reference site and the documentation. A Storybook workbench at `storybook.mapcairn.com` shows the map element's states, toolbars and design foundations. It is not part of the packages. ([#1565](https://github.com/MapCairn/mapcairn/pull/1565), [#1567](https://github.com/MapCairn/mapcairn/pull/1567), [#1542](https://github.com/MapCairn/mapcairn/pull/1542))

### What got better

- Small screens at 200% text work: the bar, the Draw toolbar, the sheet, the map key and Settings stay reachable on a 320 by 568 phone, a "more below" cue no longer covers a button, and the end stack gives way when a sheet leaves it less than one control of room. ([#1422](https://github.com/MapCairn/mapcairn/pull/1422), [#1415](https://github.com/MapCairn/mapcairn/pull/1415), [#1436](https://github.com/MapCairn/mapcairn/pull/1436), [#1530](https://github.com/MapCairn/mapcairn/pull/1530), [#1557](https://github.com/MapCairn/mapcairn/pull/1557))
- A button's accessible name now contains its visible label, so someone who says what they see can activate it. The travel-time buttons are named "Show the area reachable in 5 min", and the Afrikaans Centre button names "middel". ([#1555](https://github.com/MapCairn/mapcairn/pull/1555))
- The Draw group's legend no longer repeats the shape's name. A line or area reads its point count or "Point 2 of 3", and a circle's group reads "Radius". ([#1523](https://github.com/MapCairn/mapcairn/pull/1523), [#1553](https://github.com/MapCairn/mapcairn/pull/1553))
- The Undo offer after turning layers off has no countdown, so it cannot lapse while someone looks away. It stays until Undo is used or a layer is switched by hand, so a test of yours that waits for it to go should switch a layer instead. ([#1517](https://github.com/MapCairn/mapcairn/pull/1517))
- Colours you may notice. In light, the pin and the accuracy ring are darker, drawn shapes are magenta and the measure crosshair is amber. The stop discs on a route no longer take the host accent, the route and the travel-time area follow the theme, the area has a casing round its edge, and the map redraws when the system theme changes. In dark, filled controls are a stronger blue and a selected row is deeper, with an accent edge at its start. A host accent does not change map selection or the route, and under forced colours the map's marks keep their fixed colours. ([#1571](https://github.com/MapCairn/mapcairn/pull/1571), [#1572](https://github.com/MapCairn/mapcairn/pull/1572), [#1574](https://github.com/MapCairn/mapcairn/pull/1574))
- A failed search says why, a waiting Locate shows it, and a new pin stays in view. Clearing the search box clears the pin that a search put there. ([#1351](https://github.com/MapCairn/mapcairn/pull/1351), [#1518](https://github.com/MapCairn/mapcairn/pull/1518))
- A rainfall layer's colour scale is in the map key as words instead of a long description. ([#1524](https://github.com/MapCairn/mapcairn/pull/1524))
- A layer whose tiles all answer 404 is now reported as unavailable, and the adapter's repaint workarounds are gone. ([#1483](https://github.com/MapCairn/mapcairn/pull/1483))
- The packed source maps no longer carry source text, and the browser bundle is minified further. ([#1454](https://github.com/MapCairn/mapcairn/pull/1454), [#1432](https://github.com/MapCairn/mapcairn/pull/1432))
- Smaller fixes: the cursor coordinates stay while the pointer is over the credits, a fitted shape stays clear of the chrome, and every Draw control shows on a short phone. ([#1529](https://github.com/MapCairn/mapcairn/pull/1529), [#1420](https://github.com/MapCairn/mapcairn/pull/1420), [#1503](https://github.com/MapCairn/mapcairn/pull/1503))
- The feature query and selection ports (`FeatureQuery`, `FeatureSelection`, `MemoryFeatureSelection` and their types, fakes and contract runners) are now `@beta` instead of `@public`, so they may change in a minor release before 1.0.0. ([#1478](https://github.com/MapCairn/mapcairn/pull/1478))
- A new layer definition kind counts as additive, not breaking. If you build `LayerDefinition` values and switch over `kind` with a `never` check, handle an unknown kind in the default branch. ([#1475](https://github.com/MapCairn/mapcairn/pull/1475))

### What to change when you upgrade

**Tools and the Draw surface.** The interface moved, and the 0.4.0 names went. `MapTool` gains `"layers"` and `"commands"`, and the names `"map-options"` and `"measure"` are removed, so they now throw a `MountMapError` like any name that is not a tool. A map that names only `"measure"` should name `"draw"`. A page that finds a button by its old icon-only `aria-label` needs the new visible names. An exhaustive `switch` over `MapTool` needs the new cases. ([#1361](https://github.com/MapCairn/mapcairn/pull/1361), [#1366](https://github.com/MapCairn/mapcairn/pull/1366), [#1406](https://github.com/MapCairn/mapcairn/pull/1406), [#1472](https://github.com/MapCairn/mapcairn/pull/1472))

Before:

```html
<mapcairn-map tools="search map-options measure settings"></mapcairn-map>
```

After:

```html
<mapcairn-map tools="search layers draw settings commands"></mapcairn-map>
```

**The Measure surface is removed.** Measure is part of Draw. `startMeasure`, `stopMeasure`, `announceMeasureTotal` and `SurfaceState.resumeMeasure` are gone, and `"measure"` is no longer a member of `SurfaceKind`, `SURFACE_KINDS`, `FocusTarget` or `FOCUS_TARGETS`. The focus target `"map-options"` is now `"layers"`. `announceMeasureTotal` has no replacement, and `showMeasurement` is unchanged. The server skeleton no longer draws a Measure button: `chromeSkeletonHtml` draws Draw only with `draw: true`, and its new `commands: true` option draws the Commands button. Opening Draw now starts on Line, where it started on Polygon. ([#1472](https://github.com/MapCairn/mapcairn/pull/1472), [#1361](https://github.com/MapCairn/mapcairn/pull/1361))

Before:

```ts
import { startMeasure, stopMeasure } from "@mapcairn/sdk";
import type { FocusTarget } from "@mapcairn/sdk";
dispatch(startMeasure());
const target: FocusTarget = "map-options";
```

After:

```ts
import { startDraw } from "@mapcairn/sdk";
import type { FocusTarget } from "@mapcairn/sdk";
dispatch(startDraw());
const target: FocusTarget = "layers";
```

**The first-visit tour is removed.** The element has no tour of its own, so a page that wants one draws it itself. Delete the `tour` option and property (a JavaScript caller that still sets it is ignored) and any use of `MountTour`, `MountTourCard`, `MountTourStep`, `TourStep`, `TourState`, `TourAction`, `TourAdvance`, `TourSnapshot`, `TOUR_ADVANCE_KINDS`, `TOUR_SIDES`, `tourReducer`, `initialTourState`, `stepDone`, `shouldOfferTour` and `announceTourSkipped`. `Settings.tourSeen` is gone from the `Settings` type, so a `SettingsStore` of your own can drop the key. No stored format changed: the reference site deletes a `mapcairn:tourSeen` entry left by an earlier visit. ([#1472](https://github.com/MapCairn/mapcairn/pull/1472))

Before:

```ts
import type { MountTour } from "@mapcairn/sdk";
const tour: MountTour = { version: 1, steps: [], welcome, ending };
element.tour = tour;
```

After:

```ts
// Nothing to set: the element has no tour.
```

**The server skeleton's copy changed.** `EndStackSkeletonCopy` loses `mapOptions`, `directions`, `draw`, `settings` and `measure`, and `ChromeSkeletonCopy` gains `bar` (`BarSkeletonCopy`, with an optional `commands`). `chromeSkeletonCopy(catalogue)` fills all of it, so a host that uses it changes nothing. ([#1366](https://github.com/MapCairn/mapcairn/pull/1366), [#1406](https://github.com/MapCairn/mapcairn/pull/1406), [#1472](https://github.com/MapCairn/mapcairn/pull/1472))

Before:

```ts
chromeSkeletonHtml({
  copy: { ...copy, endStack: { ...copy.endStack, measure: "Measure" } },
  directions,
  draw,
});
```

After:

```ts
chromeSkeletonHtml({ copy, directions, draw });
```

**`MapCairnMapElement` and `MapHandle` gain `openPalette()`.** Both interfaces now require `openPalette(): void` and `registerCommands(source)`, so a host that implements either one must add them. `refreshLayer`, `setOverlay`, `clearOverlay` and `closeMeasurement` are optional. ([#1378](https://github.com/MapCairn/mapcairn/pull/1378))

Before:

```ts
const handle: MapHandle = { ...existingMethods };
```

After:

```ts
const handle: MapHandle = {
  ...existingMethods,
  openPalette() {
    // Open your own palette, or do nothing.
  },
  registerCommands: () => () => {},
};
```

**`defineMapCairnElement` takes only a name.** Its second `defaults` argument was documented as internal and is removed. There is no public replacement: the defaults can no longer be passed. ([#1500](https://github.com/MapCairn/mapcairn/pull/1500))

Before:

```ts
defineMapCairnElement("my-map", defaults);
```

After:

```ts
defineMapCairnElement("my-map");
```

**Message keys.** A key in a language pack that the SDK no longer reads is ignored with a console warning, and a missing key falls back to the English text. Translators need the following.

The seven "Try again" keys are one key, `app.tryAgain`. ([#1496](https://github.com/MapCairn/mapcairn/pull/1496))

Before:

```ts
"settings.language.tryAgain": "Probeer weer",
"panels.basemap.tryAgain": "Probeer weer",
"app.banner.retry": "Probeer weer",
"app.banner.tryAgain": "Probeer weer",
"tools.tryAgain": "Probeer weer",
"tools.search.retry": "Probeer weer",
"layers.tryAgain": "Probeer weer",
```

After:

```ts
"app.tryAgain": "Probeer weer",
```

The draw group legend: `tools.draw.selectedPoint` is removed, and `tools.draw.selectedPoints` takes `{count}` only. `tools.draw.pointOf` ("Point {index} of {total}") and `tools.draw.circleGroup` ("Radius") are new. ([#1523](https://github.com/MapCairn/mapcairn/pull/1523), [#1553](https://github.com/MapCairn/mapcairn/pull/1553))

Before:

```ts
"tools.draw.selectedPoint": "{label}, point {index} of {total}",
"tools.draw.selectedPoints": "{label}, {count} point|{label}, {count} points",
```

After:

```ts
"tools.draw.selectedPoints": "{count} point|{count} points",
"tools.draw.pointOf": "Point {index} of {total}",
"tools.draw.circleGroup": "Radius",
```

The travel-time button name: `tools.directions.showArea` takes `{time}`, the visible label such as "5 min", where it took `{count}`, and it is no longer plural. A translation that keeps `{count}` is reported by the language-pack check. `tools.directions.routeSummary` lost its `{how}` placeholder, and `privacy.storage.body` lost `{tourKey}`, so a translation that keeps either should drop it. ([#1555](https://github.com/MapCairn/mapcairn/pull/1555))

Before:

```ts
"tools.directions.showArea": "Show the area reachable within {count} minute|Show the area reachable within {count} minutes",
```

After:

```ts
"tools.directions.showArea": "Show the area reachable in {time}",
```

The language select: `settings.language.auto` is replaced by `settings.language.autoNamed` (with `{language}`, "English (auto)"), and `settings.language.changed` (with `{language}`) is new. The layers and bar keys: `chrome.endStack.mapOptions`, `.directions`, `.draw`, `.settings`, `.measure` and `app.sheetTitle.mapOptions` are replaced by `chrome.bar.layers`, `.directions`, `.draw`, `.settings` and `app.sheetTitle.layers`, and `panels.basemap.title` is no longer used in favour of `panels.mapStyle.title`. Also new: `chrome.bar.label`, `chrome.bar.commands`, `chrome.sheet.back`, `layers.details.summary`, `layers.details.label`, `layers.turnOff.none`, `panels.pin.show`, and the other keys that came with the palette (`palette.*` and `keyHelp.map.palette`, `keyHelp.keys.paletteCtrl`, `keyHelp.keys.paletteMeta`) and the Draw buttons and reasons (`tools.draw.addPointLabel`, `movePointLabel`, `insertPointLabel`, `removePointLabel`, `smallerRadiusLabel`, `largerRadiusLabel`, `radiusToCentreLabel`, `shapesLabel`, `selectPointFirst`, `selectShapeFirst`, `atFewestPoints`, `nothingToUndo`, `nothingToRedo`). The reference host adds `layer.rainfall.key.1` to `.6`. The English text of `tools.draw.mode.polygon` is now "Area", and `draw.shapeLabel.polygon`, `draw.discarded.polygon`, `draw.issue.too-few-vertices` and `draw.hint.polygon` changed with it. ([#1419](https://github.com/MapCairn/mapcairn/pull/1419), [#1366](https://github.com/MapCairn/mapcairn/pull/1366), [#1361](https://github.com/MapCairn/mapcairn/pull/1361), [#1524](https://github.com/MapCairn/mapcairn/pull/1524))

Forty-one keys went with the tour and Measure. Delete them from a catalogue of your own: `announce.measureArea`, `announce.measureDistance`, `announce.tourSkipped`, `app.tour.*` (11), `chrome.endStack.*` (5), `panels.help.tourDescription`, `panels.help.tourHeading`, `panels.help.tourStart`, `panels.pin.note`, `tools.measure.*` (8), `tools.tour.*` (9) and `app.sheetTitle.mapOptions`. ([#1472](https://github.com/MapCairn/mapcairn/pull/1472))

**A map key row can have no colour.** `LegendEntry.colour` is optional and `LegendEntry.swatch` gains `"none"`, for a tile layer's legend row that has no swatch because the provider draws the colours. `TileLayerDefinition.legend[].colour` is optional too. Draw the words and no glyph. ([#1524](https://github.com/MapCairn/mapcairn/pull/1524))

Before:

```ts
const slot: string = legendFor(definition, catalogue).entries[0].colour;
```

After:

```ts
const slot: string | undefined = legendFor(definition, catalogue).entries[0].colour;
// A row with no colour has swatch "none": draw its words and no glyph.
```

**`@mapcairn/theme` gains two colour roles.** `AccentRole` adds `"accentFill"` and `"selectedRow"`, so a `switch` that names every case of `DerivedRole.role` or `AccentFailure.role` stops compiling. `AccentResolution` gains `fill` (`FillColours`, `@beta`), and `resolveAccent` lists six derived roles for each theme where it listed four. `createThemeStylesheet` writes the pair whenever it writes a role the pair is measured against, so regenerate the stylesheet you made with `createThemeStylesheet` after upgrading. The new colour roles (`accentFill`, `selectedRow`, `mapDrawLine`, `mapDrawFill`, `mapSelection`, `mapSelectionFill`, `mapRoute`, `mapRouteCasing`) are added at the end of `colourRoleNames`, and `mapOverlayTokens` gains `drawLine`, `drawFill`, `selection` and `selectionFill`, all `@beta`. The generated custom property names are hashed and change when you rebuild, so do not hard-code them. ([#1573](https://github.com/MapCairn/mapcairn/pull/1573), [#1561](https://github.com/MapCairn/mapcairn/pull/1561), [#1571](https://github.com/MapCairn/mapcairn/pull/1571))

Before:

```ts
function describe(role: AccentRole): string {
  switch (role) {
    case "accent":
    case "accentTint":
    case "accentContrast":
    case "focusRing":
      return role;
  }
}
```

After:

```ts
function describe(role: AccentRole): string {
  switch (role) {
    case "accent":
    case "accentTint":
    case "accentContrast":
    case "focusRing":
    case "accentFill":
    case "selectedRow":
      return role;
  }
}
```

**The `maplibre-gl` peer is now `^6.21.0`.** The adapter relies on 6.21 reporting a 404 tile as an errored tile and going idle itself, so earlier versions are not supported. This applies to `@mapcairn/adapter-maplibre` and `@mapcairn/sdk`. ([#1483](https://github.com/MapCairn/mapcairn/pull/1483))

Before:

```json
{ "dependencies": { "maplibre-gl": "^6.18.0" } }
```

After:

```json
{ "dependencies": { "maplibre-gl": "^6.21.0" } }
```

## 0.4.0 (2026-12-05)

MapCairn is now released under Apache-2.0. `0.4.0` is the first Apache-2.0 release: `0.3.0` and every earlier version keep the licence they were published under, AGPL-3.0-only. This release also draws less while the map is panned or zoomed, and has two small changes to check when you upgrade, one of them breaking, so read "What to change when you upgrade".

### What is new

**Apache-2.0.** The five SDK packages, the reference site, the examples and the documentation are licensed under Apache-2.0, which lets you use MapCairn in a closed-source application. It includes a patent grant from contributors. Each package ships `LICENSE` and `NOTICE` files, and the licence says what to keep when you redistribute them. The contributor licence agreement is gone: a contribution is licensed under Apache-2.0, as section 5 of the licence says, and its author keeps the copyright. [What the Apache-2.0 licence means for your project](https://github.com/MapCairn/mapcairn/blob/main/sites/docs/docs/guides/licence.md) explains it. ([#1333](https://github.com/MapCairn/mapcairn/pull/1333))

### What got better

- The map does less work during a pan or a zoom. While only the view changes, and for a pointer move outside the measure and draw tools, `<mapcairn-map>` updates the readout, the credits and any compass or zoom buttons that changed instead of redrawing the whole interface, and it no longer rewrites values that are the same. ([#1334](https://github.com/MapCairn/mapcairn/pull/1334))
- Exporting the map on screen rejects at once when the adapter has been destroyed, and a data layer that cannot be restored no longer stops the others. ([#1316](https://github.com/MapCairn/mapcairn/pull/1316))
- A message placeholder is filled only from a value you passed, so text such as `{constructor}` is left as written, and a catalogue loaded through any thenable is awaited. ([#1316](https://github.com/MapCairn/mapcairn/pull/1316))
- A tap on the map no longer stays on "looking up" when a layer source answers `identify` with a plain value instead of a promise. ([#1317](https://github.com/MapCairn/mapcairn/pull/1317))
- Translators: no message key is new or removed. The English text of `host.about.text` names Apache-2.0, and `draw.import.refusal.drawing-full` no longer suggests a smaller file, because a tap can now be refused with it. ([#1333](https://github.com/MapCairn/mapcairn/pull/1333), [#1339](https://github.com/MapCairn/mapcairn/pull/1339))

### What to change when you upgrade

**A full drawing refuses another shape.** The drawing's cap of 1,000 shapes is now held by the drawing reducer, not only by the file picker, so a tap, an `import` or a `load` that would pass it is refused and announced. The `issue` of a rejected `DrawEvent` is therefore a `DrawRefusal`, a new type that is `DrawIssue` or `"drawing-full"`. If you look the issue up in `DRAW_ISSUE_MESSAGES`, use `announceDrawEvent` or handle `"drawing-full"` first. ([#1320](https://github.com/MapCairn/mapcairn/pull/1320))

Before:

```ts
if (state.lastEvent?.type === "rejected") {
  const words = DRAW_ISSUE_MESSAGES[state.lastEvent.issue];
}
```

After (`units` is your `UnitSystem`; `announceDrawEvent` is typed to return `Message | null`):

```ts
if (state.lastEvent?.type === "rejected") {
  const words = announceDrawEvent(state.lastEvent, state.shapes, units);
  if (words) {
    // Show or announce the words.
  }
}
```

**A box across the antimeridian runs past 180.** `boundsAroundPoint` no longer clamps longitude, so near the antimeridian `east` is past 180, or `west` below -180, and fitting the map to the box goes the short way. It is never wider than the world, and `showResult` on the element and the handle takes it as it is. Change only code of your own that expects both edges to stay between -180 and 180. ([#1316](https://github.com/MapCairn/mapcairn/pull/1316), [#1339](https://github.com/MapCairn/mapcairn/pull/1339))

Before:

```ts
const { west, east } = boundsAroundPoint(centre, radius);
const edges = [west, east];
```

After:

```ts
const inRange = (lng: number) => ((((lng + 180) % 360) + 360) % 360) - 180;
const { west, east } = boundsAroundPoint(centre, radius);
// A box across the antimeridian now has its west edge east of its east edge.
const edges = [inRange(west), inRange(east)];
```

## 0.3.0 (2026-12-04)

The interface of the SDK is now one standard custom element, `<mapcairn-map>`, and no SDK package depends on React. The React components, hooks and primitives, and the `@mapcairn/react` package, are removed, so read "What to change when you upgrade" first. [Migrate from 0.2.0 to the map element](https://github.com/MapCairn/mapcairn/blob/main/sites/docs/docs/guides/migrate-to-the-element.md) walks through each way an app used 0.2.0, with a Before and an After for it.

### What is new

**One element, wherever HTML and JavaScript run.** `<mapcairn-map>` draws the chrome around the map, the bottom sheet and its panels, and the search, locate, measure, draw and directions tools, with the first-visit tour, the basemap failure notice and the connection notice. Call `defineMapCairnElement()` from `@mapcairn/map` (or the root of `@mapcairn/sdk`), then set `services` on the element. It takes the attributes `latitude`, `longitude`, `zoom`, `bearing`, `basemap`, `theme`, `label`, `language`, `tools`, `region-id` and `main-landmark`, and sends `mapcairn-view-change`, `mapcairn-click`, `mapcairn-feature-tap`, `mapcairn-error` and `mapcairn-notice-action`. `tools` names what to draw: `search`, `map-options`, `measure`, `directions`, `draw`, `locate` and `settings`; zoom, the compass, the credits and the scale are always drawn. The interface inside the element is private. CI draws it from a plain HTML page and a plain Vite app, and from React 19. ([#1052](https://github.com/MapCairn/mapcairn/pull/1052), [#1054](https://github.com/MapCairn/mapcairn/pull/1054), [#1057](https://github.com/MapCairn/mapcairn/pull/1057), [#1068](https://github.com/MapCairn/mapcairn/pull/1068), [#1131](https://github.com/MapCairn/mapcairn/pull/1131))

**A map on a page with no bundler.** `@mapcairn/sdk/browser` is a ready-built bundle: link `browser.css`, load `browser-element.js` and write `<mapcairn-map></mapcairn-map>`, or call `mountMap(element, options)` from `browser.js`. `defineMapElement(name)` registers the element under another name. The engine's worker starts from a `blob:` address, so a strict Content Security Policy needs `worker-src blob:` and the page needs no worker file. The route has the built-in basemaps or your own, tile layers from definitions, measuring, settings kept in the page, and search and Locate me when the page supplies a provider. [A map on a server-rendered page](https://github.com/MapCairn/mapcairn/blob/main/sites/docs/docs/guides/browser-route.md) is the guide. This route is not in 0.2.0. ([#979](https://github.com/MapCairn/mapcairn/pull/979), [#985](https://github.com/MapCairn/mapcairn/pull/985), [#994](https://github.com/MapCairn/mapcairn/pull/994), [#996](https://github.com/MapCairn/mapcairn/pull/996))

**Reading and driving the map from a page.** The element and its handle gain `layersState`, a store with `getState()` and `subscribe(listener)` that lists the layers and whether each is on, and `setLayerEnabled(id, enabled)`, `chooseBasemap(id)`, `showMeasurement(mode, points)` and `showResult(result)`. `layers`, `languages` and `basemaps` take plain data. A page can name the map region with `region-id`, wrap it in the page's `main` landmark with `main-landmark`, and fill a `brand` node. It can word the notes, the About block, a credits link and the engine notice with `notes`, `about`, `creditsLink`, `privacyHref` and `engineNotice`, and give the map a first-visit `tour` as plain data. ([#1106](https://github.com/MapCairn/mapcairn/pull/1106), [#1109](https://github.com/MapCairn/mapcairn/pull/1109), [#1110](https://github.com/MapCairn/mapcairn/pull/1110), [#1112](https://github.com/MapCairn/mapcairn/pull/1112), [#1118](https://github.com/MapCairn/mapcairn/pull/1118), [#1122](https://github.com/MapCairn/mapcairn/pull/1122))

**Types for the framework you use.** `MapCairnMapProps` is the attributes and properties a template can set on the element. The documentation has a type declaration for React, Preact, Solid, Vue, Svelte, Astro and Qwik that you save in your project; CI type-checks each against the framework's types and checks that a misspelt property or a wrong value for `theme`, `zoom`, `services` or `about` is refused. Angular needs no declaration: the guide says what `CUSTOM_ELEMENTS_SCHEMA` gives and how to take a typed `ElementRef`. These checks type-check TypeScript; they do not run each framework. The element works with or without them. ([#1295](https://github.com/MapCairn/mapcairn/pull/1295))

**A message store that needs no framework.** `createMessageStore(services)` in `@mapcairn/core` resolves the language, loads a catalogue on demand, reports a failed load and retries, and a page can give it to the element as `messageStore` so the page and the map share one language. `MessageStore`, `MessageStoreState` and `MessageStoreServices` are the types. ([#1050](https://github.com/MapCairn/mapcairn/pull/1050))

**Two maps on one page.** `label` gives each map its own landmark name, the ids inside each map no longer collide, and what a labelled map announces starts with its label ("Pine: 3 results"). ([#895](https://github.com/MapCairn/mapcairn/pull/895), [#923](https://github.com/MapCairn/mapcairn/pull/923), [#1067](https://github.com/MapCairn/mapcairn/pull/1067))

**Theme your own colours, font and corners.** `ThemeOverride` takes `accent`, a single colour from which `resolveAccent` and `createThemeStylesheet` derive the tint, the text on it and the focus ring in both themes, moving the lightness only as far as WCAG 2.2 AA needs; a refused override names the nearest passing colour. It also takes `fontFamily` and `shape` (`square`, `default` or `round`). `tokens.css` now declares the metric-matched fallback face, so an app that does not load IBM Plex Sans no longer shifts when it arrives. ([#997](https://github.com/MapCairn/mapcairn/pull/997), [#879](https://github.com/MapCairn/mapcairn/pull/879), [#885](https://github.com/MapCairn/mapcairn/pull/885), [#878](https://github.com/MapCairn/mapcairn/pull/878))

**UTM and MGRS in the search box.** `parseCoordinates` reads UTM and MGRS references beside coordinate pairs, `formatUtm` and `formatMgrs` write them, and `isCoordinateText` says whether text is a coordinate. The search box answers them with no geocoder request. ([#943](https://github.com/MapCairn/mapcairn/pull/943))

**GPX and KML import.** The draw tool reads GPX waypoints, routes and tracks, and KML points, lines and polygons, on the device with no XML library and nothing sent. KMZ is not read. ([#946](https://github.com/MapCairn/mapcairn/pull/946), [#950](https://github.com/MapCairn/mapcairn/pull/950))

**Saving a layer's features.** A feed layer definition can set `saveFeatures: true` to offer Save as GeoJSON and Save as CSV, which build the file from the features already loaded (up to `MAX_SAVED_FEATURES`) and hand it to the `FileSaver` port. `canSaveFeatures`, `featuresToGeoJsonText`, `featuresToCsv`, `savedFeatureSet`, `creditLines` and `savedFileName` are exported. No layer in the SDK sets it. ([#947](https://github.com/MapCairn/mapcairn/pull/947))

**MapLibre Tile sources.** A vector tile source can declare `encoding: "mlt"` (the default is `"mvt"`). A layer whose tiles are in the other format says so and clears when tiles load. ([#982](https://github.com/MapCairn/mapcairn/pull/982))

**Selected features are highlighted**, and Help and the hidden keyboard instructions list only the keys a map has (`mapKeyHelp`). ([#929](https://github.com/MapCairn/mapcairn/pull/929), [#992](https://github.com/MapCairn/mapcairn/pull/992))

**Without React.** A headless example and guide build a map from `@mapcairn/core` and the MapLibre adapter alone. ([#934](https://github.com/MapCairn/mapcairn/pull/934))

### What got better

- No SDK package needs React, React DOM, Radix or Phosphor's React package any more; `@mapcairn/map` depends on Lit and the two vanilla-extract packages. ([#1287](https://github.com/MapCairn/mapcairn/pull/1287), [#1143](https://github.com/MapCairn/mapcairn/pull/1143))
- The saved image of a map element carries the provider credits, and `creditsLine` names the same words once, as the credits on screen do, so a saved image no longer repeats a credit. ([#1066](https://github.com/MapCairn/mapcairn/pull/1066))
- Directions: the result scrolls into view in the bottom sheet after Get route, and Cancel, Try again and Clear directions keep focus in the panel when they go away. ([#1064](https://github.com/MapCairn/mapcairn/pull/1064), [#1199](https://github.com/MapCairn/mapcairn/pull/1199))
- Focus goes back to Draw when a drawing that was resumed after a sheet is closed. ([#1065](https://github.com/MapCairn/mapcairn/pull/1065))
- "Showing again" after a layer's tiles recover is now spoken, where a zoom announcement could replace it. ([#1191](https://github.com/MapCairn/mapcairn/pull/1191))
- A layer list sorted descending keeps a boolean value last. ([#1185](https://github.com/MapCairn/mapcairn/pull/1185))
- A filled swatch in the Layers section, the map key and the feature card is drawn on the light ground the map fills over, so it looks like the polygon in the dark theme too. ([#1206](https://github.com/MapCairn/mapcairn/pull/1206))
- The credits popover no longer shows for a frame at the wrong height when the cursor readout appears, and the pin card heading follows its level. ([#1220](https://github.com/MapCairn/mapcairn/pull/1220), [#1091](https://github.com/MapCairn/mapcairn/pull/1091))
- The inline theme script keeps its text, and so its Content Security Policy hash, when a bundler renames a function. ([#1071](https://github.com/MapCairn/mapcairn/pull/1071))
- `FakeRoutingProvider` loads the geometry code on demand, so an app that builds its services with `createFakeServices` no longer carries `@turf/jsts` in its first chunk. ([#973](https://github.com/MapCairn/mapcairn/pull/973))
- Values kept through `services.settings` have the same shape as in 0.2.0, so what a visitor saved is still read.
- Translators: `describe.tilesWrongFormat`, `draw.import.refusal.gpx-unreadable`, `draw.import.refusal.kml-unreadable`, `host.map.announcement`, `host.map.named`, `layers.save.csv`, `layers.save.done`, `layers.save.doneCapped`, `layers.save.failed`, `layers.save.geojson`, `layers.save.group`, `layers.save.note` and `panels.shapes.storageNoteWithoutLink` are new message keys. The 11 `layer.<id>.dataCost` keys are removed (below). The English text of `panels.shapes.import`, of the two import refusals for a file that is not recognised or is nested too deeply, and of the search help changed to name GPX, KML, UTM and MGRS. No key was renamed.

### What to change when you upgrade

**The React interface is gone; draw the element.** The components, hooks and primitives of `@mapcairn/map` and `@mapcairn/sdk` are removed, because the interface now lives behind `<mapcairn-map>`. The deprecation notice that a removal usually gets was waived for this move only. Removed: `MapView`, `MapViewProps`, `MapChrome`, `MapChromeProps`; the providers and contexts `ServicesProvider`, `LiveRegionProvider`, `TooltipProvider`, `FocusRegistryProvider`, `SelectionProvider`, `ChromeLayoutProvider`, `StatusMessageFocusProvider`, `BasemapAvailabilityProvider` and `MapContext`, with their props and value types; the components `SearchPill`, `Attribution`, `EndStack`, `MapReadout`, `MapKey`, `LayerKey`, `LayerItem`, `LayersSection`, `ShapesSection`, `SettingsSection`, `HelpSection`, `PinSection`, `PinCard`, `PinMarker`, `BasemapPicker`, `ExportSection`, `FeatureCard`, `TourCard`, `DirectionsPanel`, `DirectionsOverlay`, `DrawToolbar`, `DrawOverlay`, `DrawMapBindings`, `MeasureToolbar`, `MeasureOverlay`, `MapDataLayers`, `MapDirections`, `MapOverlayLayer`, `AccuracyCircle`, `CentreCrosshair`, `CursorCoordinates`, `IdentifyStatus`, `MarkerGlyph` and `SelectionMarker`, each with its `...Props` type; the primitives `Button`, `Chip`, `ControlGroup`, `EmptyState`, `Icon`, `IconButton`, `Isolate`, `ListRow`, `Section`, `SegmentedControl`, `Sheet`, `SheetContent`, `SkipLink`, `Slider`, `StatusMessage`, `Subheading`, `Surface`, `Switch`, `Tooltip` and `VisuallyHidden`, each with its `...Props` type. Every removed name is listed in the migration guide. ([#1131](https://github.com/MapCairn/mapcairn/pull/1131), [#1132](https://github.com/MapCairn/mapcairn/pull/1132))

Before:

```tsx
import {
  FocusRegistryProvider,
  LiveRegionProvider,
  MapChrome,
  MapView,
  SearchPill,
  ServicesProvider,
  TooltipProvider,
} from "@mapcairn/sdk";

<ServicesProvider services={services}>
  <LiveRegionProvider>
    <TooltipProvider>
      <MapView initialView={view} basemap={basemap} chrome={renderChrome} />
    </TooltipProvider>
  </LiveRegionProvider>
</ServicesProvider>;
```

After:

```ts
import "@mapcairn/sdk/styles.css";
import { defineMapCairnElement, type MapCairnMapElement } from "@mapcairn/sdk";

defineMapCairnElement();
const map = document.createElement("mapcairn-map") as MapCairnMapElement;
map.setAttribute("latitude", "-33.92");
map.setAttribute("longitude", "18.42");
map.setAttribute("zoom", "11");
map.setAttribute("tools", "search");
map.services = services;
document.body.append(map);
```

Give `mapcairn-map` `display: block` and a height in your stylesheet. `MapView`'s `initialView` and `basemap` are the `latitude`, `longitude`, `zoom`, `bearing` and `basemap` attributes, which are first-visit defaults that the shared link and saved settings win over. `onViewChange`, `onClick`, `onEngineError` and `onFeatureTap` are the events `mapcairn-view-change`, `mapcairn-click`, `mapcairn-error` and `mapcairn-feature-tap`. `MapChrome`'s slots are the `tools` attribute, the `tour` property and the `brand` node.

**The hooks are removed.** For a service, read the member of the `services` object you built. For text, use `createMessageStore`. For the map's state, use the element's `layersState` and its handle. Removed: `useAnnounce`, `useBasemapAvailability`, `useBasemaps`, `useChromeLayout`, `useClipboard`, `useDataLayers`, `useDirections`, `useDraw`, `useFeatureQuery`, `useFeatureSelection`, `useFileOpener`, `useFileSaver`, `useFocusElement`, `useFocusReturn`, `useFocusTarget`, `useFormatMessage`, `useFreeCentre`, `useIdentifyFeedback`, `useLanguageLoad`, `useLanguages`, `useLayers`, `useLocate`, `useLocationProvider`, `useLongPress`, `useMap`, `useMapAdapterFactory`, `useMeasure`, `useMessages`, `useOnline`, `useOptionalMessages`, `useOptionalServices`, `usePlacement`, `usePreferences`, `useResolveText`, `useReverseAddress`, `useRoutingProvider`, `useSearch`, `useSearchProvider`, `useSelection`, `useSelectionStore`, `useServices`, `useSettings`, `useSuggestionProvider`, `useSuggestions`, `useTheme`, `useThemeSource`, `useTour` and `useUrlState`, with their state, result and option types (`UseDataLayersOptions`, `UseDraw`, `UseSearch`, `UseSettings`, `UseTheme` and the others listed in the guide).

Before:

```tsx
import { useDataLayers } from "@mapcairn/sdk";

const layers = useDataLayers();
layers.setEnabled("earthquakes", true);
```

After:

```ts
import type { MapCairnMapElement } from "@mapcairn/sdk";

export function turnOn(map: MapCairnMapElement): void {
  map.setLayerEnabled("earthquakes", true);
}

export function watch(map: MapCairnMapElement): () => void {
  return map.layersState.subscribe(() => {
    console.log(map.layersState.getState().layers);
  });
}
```

**The helpers and constants are removed.** They were the interface's working parts and nothing replaces them; an app that drew layers itself works from the layer and adapter types of `@mapcairn/core`. Removed helpers: `drawingForImage`, `endStackMinHeightForZoom`, `featureBounds`, `featureOutlines`, `featurePosition`, `fillSlots`, `mapKeyBlocks`, `nextHeadingLevel`, `paletteColour`, `toLookRule`, `toMapFeatures`, `toMapHeatmap`, `toMapVector`, `toStyledShapes`, `toVectorHeatmaps` and `visuallyHidden`. Removed constants: `AREA_LAYER_ID`, `ATTRIBUTION_FADE_MS`, `ATTRIBUTION_HOLD_MAX_MS`, `ATTRIBUTION_INTRO_MS`, `DRAW_ANNOUNCE_DELAY_MS`, `IDENTIFY_FEEDBACK_MS`, `IDENTIFY_TIMEOUT_MS`, `LONG_PRESS_DELAY_MS`, `MAX_IDENTIFY_LAYERS`, `MAX_OUTLINE_POINTS`, `MEASURE_ANNOUNCE_DELAY_MS`, `MEASURE_VERTEX_RADIUS_PX`, `MIN_ACCURACY_RADIUS_PX`, `MIN_SEARCH_LENGTH`, `MIN_SUGGEST_LENGTH`, `REVEAL_DETENT`, `ROUTE_CASING_LAYER_ID`, `ROUTE_LAYER_ID`, `SCALE_BAR_IDLE_MS`, `SCALE_BAR_MAX_WIDTH_PX`, `SHOW_ON_MAP_MIN_ZOOM`, `SUGGEST_COOLDOWN_MS`, `SUGGEST_DEBOUNCE_MS`, `SUGGEST_FAILURE_LIMIT`, `UNAVAILABLE_FOR_MS`, `UNDO_TIMEOUT_MS` and `VIEW_SETTLE_MS`.

Before:

```ts
import { LONG_PRESS_DELAY_MS, toMapVector } from "@mapcairn/map";
```

After:

```ts
import type { MapAdapter, VectorTileLayerDefinition } from "@mapcairn/core";
```

**The skeleton is a function that returns HTML.** `ChromeSkeleton`, `AttributionSkeleton`, `EndStackSkeleton` and `SearchPillSkeleton`, and their props types, are removed. `chromeSkeletonHtml` returns the same markup as a string with every word escaped, and adds no script or style attribute, so it also works in the markup of any server. `chromeSkeletonCopy` is unchanged. The page removes the skeleton once the element has drawn its map region. ([#1115](https://github.com/MapCairn/mapcairn/pull/1115))

Before:

```tsx
import { ChromeSkeleton, chromeSkeletonCopy } from "@mapcairn/map";

<div aria-busy="true">
  <ChromeSkeleton copy={chromeSkeletonCopy(messages)} directions draw />
</div>;
```

After:

```tsx
import { chromeSkeletonCopy, chromeSkeletonHtml } from "@mapcairn/map";

<div
  aria-busy="true"
  dangerouslySetInnerHTML={{
    __html: chromeSkeletonHtml({
      copy: chromeSkeletonCopy(messages),
      directions: true,
      draw: true,
    }),
  }}
/>;
```

**`@mapcairn/react` and `@mapcairn/sdk/react` are gone, and the release set is five packages.** Its nine exports are removed: `useLatestRef`, `useReadingDirection`, `ReadingDirection`, `useModelContextTool`, `isModelContextSupported`, `ModelContextProvider`, `ModelContextToolContentBlock`, `ModelContextToolDefinition` and `ModelContextToolResult`. `ReadingDirection` is the same type from `@mapcairn/core` or the root of `@mapcairn/sdk`. The guide has small replacements for the two hooks and for registering a WebMCP tool; a public registration is planned for a later release. ([#1131](https://github.com/MapCairn/mapcairn/pull/1131))

Before:

```tsx
import { useModelContextTool, useReadingDirection } from "@mapcairn/sdk/react";
```

After:

```ts
import type { ReadingDirection } from "@mapcairn/sdk";
```

**React and React DOM are no longer peer dependencies.** No SDK package imports them, so the install line loses them. Your own app keeps its React if it has any.

Before:

```bash
npm install @mapcairn/sdk react react-dom maplibre-gl
```

After:

```bash
npm install @mapcairn/sdk maplibre-gl
```

**`@mapcairn/map` and `@mapcairn/adapter-maplibre` take their sibling packages as exact peers.** In 0.2.0 they depended on `@mapcairn/core` and `@mapcairn/theme`, which could leave an app with two copies of `core`. Now list them yourself, at the same version. Listing `@mapcairn/core` at another version fails the npm install with `ERESOLVE`. An app that installs `@mapcairn/sdk` alone needs no change. ([#976](https://github.com/MapCairn/mapcairn/pull/976))

Before:

```bash
npm install @mapcairn/adapter-maplibre maplibre-gl
```

After:

```bash
npm install @mapcairn/adapter-maplibre @mapcairn/core @mapcairn/theme maplibre-gl
```

**`TourStep` moved to `@mapcairn/core`, and `ScaleBar` is a type.** `TourStep` is no longer exported from `@mapcairn/map`; the root of `@mapcairn/sdk` still exports it. It gained an optional `opens` field, the section Map options opens on while the step is current. At the root of `@mapcairn/sdk`, `ScaleBar` was the component and is now the measurement type of `@mapcairn/core` that `computeScaleBar` returns; `ScaleBarProps` is removed. ([#1076](https://github.com/MapCairn/mapcairn/pull/1076))

Before:

```ts
import type { TourStep } from "@mapcairn/map";
```

After:

```ts
import type { TourStep } from "@mapcairn/core";
```

**The layer-level `dataCost` is removed.** Nothing has read `LayerDefinitionBase.dataCost` since the data saver went. A typed layer definition that still sets it fails the excess-property check; a definition loaded from data that carries it still validates. The detail source keeps its own `dataCost`. Eleven `MessageKey` members are removed: `layer.earth-at-night.dataCost`, `layer.earthquakes.dataCost`, `layer.fire-hotspots-viirs.dataCost`, `layer.fire-hotspots.dataCost`, `layer.gdacs.dataCost`, `layer.imagery.dataCost`, `layer.population.dataCost`, `layer.rainfall-half-hourly.dataCost`, `layer.rainfall.dataCost`, `layer.sea-temperature-anomaly.dataCost` and `layer.world-countries.dataCost`. A catalogue typed as `MessageCatalogue` must drop them. ([#827](https://github.com/MapCairn/mapcairn/pull/827))

Before:

```ts
const earthquakes = { id: "earthquakes", dataCost: "about 30 KB" /* ... */ };
```

After:

```ts
const earthquakes = { id: "earthquakes" /* ... */ };
```

**A stylesheet for an `#id` or `.class` scope follows the scope's own `data-theme`.** A mounted map writes `data-theme` on its own element, and `createThemeStylesheet` now reads it there when the scope has one, and reads `<html>` or the device only while it has none. In 0.2.0 it always read `<html>` or the device. A host that puts its own `data-theme` on the scope element must set it to `light` or `dark`; another value such as `auto` matches no rule, so the host's colours do not apply. Generate the stylesheet again: the scope now has six colour contexts, not four. A scope with no attribute of its own behaves as before. ([#1072](https://github.com/MapCairn/mapcairn/pull/1072))

Before:

```html
<div id="map" data-theme="auto"></div>
```

After:

```html
<div id="map" data-theme="light"></div>
```

**Exhaustive switches need new cases.** `ShapeImportRefusal` gained `gpx-unreadable` and `kml-unreadable`, and `MapEngineErrorReason` gained `interface-load-failed`, which the element sends in `mapcairn-error` when the part of its interface that loads on demand does not load. It is not a basemap failure. ([#946](https://github.com/MapCairn/mapcairn/pull/946), [#950](https://github.com/MapCairn/mapcairn/pull/950), [#1046](https://github.com/MapCairn/mapcairn/pull/1046))

Before:

```ts
switch (reason) {
  case "webgl-unavailable":
  case "load-failed":
  case "stopped":
  case "export-failed":
    return retry();
}
```

After:

```ts
switch (reason) {
  case "webgl-unavailable":
  case "load-failed":
  case "interface-load-failed":
  case "stopped":
  case "export-failed":
    return retry();
}
```

**An adapter or a host that builds these types must add the new members.** `MapAdapterControls` requires `simulateTileFormatFailure(layerId)`, `MapEvents` requires `tileLayerWrongFormat`, and the `vector` member of `DrawnLayer` has an optional `encoding`. `ThemeStylesheetCreated` has a required `derived` list and `ThemeStylesheetRefused` a required `failures` list. A host that only reads the results needs no change. ([#982](https://github.com/MapCairn/mapcairn/pull/982), [#997](https://github.com/MapCairn/mapcairn/pull/997))

Before:

```ts
class MyAdapterControls implements MapAdapterControls {
  // ... the members of 0.2.0
}
```

After:

```ts
class MyAdapterControls implements MapAdapterControls {
  // ... the members of 0.2.0
  simulateTileFormatFailure(layerId: string): void {
    // report a tileLayerWrongFormat event for the layer
  }
}
```

## 0.2.0 (2026-11-23)

This release removes the data saver setting and makes the default basemap follow the theme. Both change the public API, so read "What to change when you upgrade" first.

### What is new

**The default basemap follows the theme.** Until a visitor chooses one, the map is Bright in the light theme and Fiord in the dark theme, so a first visit in dark mode no longer shows dark controls over a bright map. Once someone picks a basemap it stays. `createBasemapCatalogue` takes the pair as data, and `defaultBasemapFor` and `resolveBasemapFor` read it. ([#649](https://github.com/MapCairn/mapcairn/pull/649))

**Image export across the antimeridian.** `toImage` accepts a box such as a Fiji-sized view (`west: 178.44`, `east: 180.1`) instead of refusing it as invalid. ([#742](https://github.com/MapCairn/mapcairn/pull/742))

**One place, one Enter.** In the search box, Enter on a single match moves the map there and says "Showing Cape Town on the map." `useSearch` takes an optional `onPick` to change that. ([#647](https://github.com/MapCairn/mapcairn/pull/647))

**An About link in the credits.** `Attribution` takes `aboutLink`, and `introHeld` keeps the first showing of the credits back while a tour card is on screen. ([#647](https://github.com/MapCairn/mapcairn/pull/647))

**Phosphor icons.** The interface now draws Phosphor icons. `Icon` has a `filled` prop and `IconComponent` takes `weight`. ([#692](https://github.com/MapCairn/mapcairn/pull/692))

**Every API member has a description.** The API reference now describes each exported member of `@mapcairn/core` and `@mapcairn/map`, and the docs site builds it from the packages. ([#731](https://github.com/MapCairn/mapcairn/pull/731), [#733](https://github.com/MapCairn/mapcairn/pull/733))

### What got better

- The map works with `maplibre-gl` 6.19: the globe no longer fails to hide places on the far side. ([#765](https://github.com/MapCairn/mapcairn/pull/765))
- Data layer tile requests send no referrer. ([#666](https://github.com/MapCairn/mapcairn/pull/666))
- A data layer removed while the basemap is changing no longer leaves its tiles registered. ([#698](https://github.com/MapCairn/mapcairn/pull/698))
- The surface colour behind panels is more opaque, so place names no longer show through panel text. ([#647](https://github.com/MapCairn/mapcairn/pull/647))
- The package READMEs show the npm version and GitHub Release badges. ([#752](https://github.com/MapCairn/mapcairn/pull/752))

- Translators: `announce.searchPicked`, `host.credits.about` and `host.map.noScript` are new message keys. The three data saver keys are removed (below).

### What to change when you upgrade

**The data saver setting is gone.** The data saver and slow-connection check had no other use, so the setting, the check and everything built on them are removed. The SDK now behaves as it did with data saver off: basemap thumbnails always show and no basemap leaves layers out. A `saveData` value that an earlier visit stored is ignored. Removed: `DevicePreferencesValue.saveData`, `Settings.saveData`, `BasemapDefinition.saveDataOmitLayers`, `MapMountOptions.saveData`, `MapBasemapOptions`, `omittedLayers`, `usesMoreData`, `useSaveData`, and the message keys `settings.saveData.label`, `settings.saveData.description` and `panels.basemap.usesMoreData`. ([#747](https://github.com/MapCairn/mapcairn/pull/747))

Before:

```ts
await adapter.setBasemap(basemap, { saveData: true });
mount(host, { saveData: settings.saveData });
```

After:

```ts
await adapter.setBasemap(basemap);
mount(host);
```

**`Settings.basemapId` can be `null`.** `null` means the visitor never chose, so the theme's default basemap applies. A custom `SettingsStore` must hold `null` and start with it, which `runSettingsStoreContract` now checks. ([#649](https://github.com/MapCairn/mapcairn/pull/649))

Before:

```ts
const id: string = settings.basemapId;
```

After:

```ts
const basemap = resolveBasemapFor(catalogue, settings.basemapId, theme);
```

**`BackdropName` has a new member, `defaultDarkBasemap`.** A `switch` over it that names every case stops compiling until you add it. ([#649](https://github.com/MapCairn/mapcairn/pull/649))

Before:

```ts
case "defaultBasemap":
  return lightLand;
```

After:

```ts
case "defaultBasemap":
  return lightLand;
case "defaultDarkBasemap":
  return DEFAULT_DARK_BASEMAP_BACKGROUND;
```

**`BasemapPicker` calls `onChange` for the basemap already shown.** Pressing the current tile counts as choosing it, so a visitor on the dark default can keep Fiord. Ignore a call for the current id if you treat each call as a change. ([#649](https://github.com/MapCairn/mapcairn/pull/649))

Before:

```tsx
<BasemapPicker onChange={(id) => save(id)} />
```

After:

```tsx
<BasemapPicker onChange={(id) => id !== current && save(id)} />
```

**Icons take `weight`, not `strokeWidth`.** The `size.iconStroke` token is removed too. ([#692](https://github.com/MapCairn/mapcairn/pull/692))

Before:

```tsx
<Icon icon={MyIcon} strokeWidth={1.5} />
```

After:

```tsx
<Icon icon={MyIcon} />
```

## 0.1.0 (2026-11-21)

This is MapCairn's first release. MapCairn is an open-source SDK for maps that serve the public: open data maps, hazard maps and the other maps a council, a research group or a community puts in front of people. It gives you the whole interface around a map, on MapLibre GL JS, React and a set of typed design tokens, so your team can spend its time on the data instead. The repository also holds the playground, a reference site built from these same packages.

### What is new

**One install.** For most apps, `@mapcairn/sdk` is the only MapCairn package you need:

```bash
npm install @mapcairn/sdk react react-dom maplibre-gl
```

It needs React 19 and `maplibre-gl` 6.18 or later. One stylesheet, `@mapcairn/sdk/styles.css`, brings in the tokens, the interface and the engine's styles. The interface comes from `@mapcairn/sdk` and the MapLibre adapter from `@mapcairn/sdk/adapter-maplibre`, so an app that never imports the adapter carries no map engine. The [quick start in the README](https://github.com/MapCairn/mapcairn/blob/main/README.md#embed-a-map) is a whole app in three files.

**Six packages, released together.** They share one version and one changelog.

- `@mapcairn/sdk`: everything below, from one name. It has no code of its own.
- `@mapcairn/core`: the ports (the small interfaces every service sits behind), the pure logic, the basemap definitions, and an in-memory fake and a shared contract suite for each port. No React and no browser globals.
- `@mapcairn/map`: the map interface, `MapView` and the services provider.
- `@mapcairn/react`: generic React hooks.
- `@mapcairn/theme`: the typed design tokens for the light and dark themes, and their contrast checks.
- `@mapcairn/adapter-maplibre`: the MapLibre GL JS adapter and its engine styles, with `maplibre-gl` as a peer dependency.

The single packages are the advanced option, for a host that wants fewer dependencies or only one piece, such as `@mapcairn/core` on its own in a test.

**A finished map interface.** Out of the box you get:

- a choice of basemaps, on a flat map or a globe;
- place search, with suggestions as you type if the host turns them on;
- measuring distance and area, and drawing and editing points, lines, polygons and circles;
- importing and exporting shapes as GeoJSON, CSV and WKT, and links that share the view, the basemap, the layers and the shapes;
- data layers written as data (feeds, raster and vector tiles, heatmaps, and queries for what is in view), with the key, the feature card and the list built for you;
- a pin, whose address is looked up only when someone asks;
- saving the map as an image;
- zoom, compass and locate controls, and a bottom sheet that becomes a side panel on a wide screen.

You can test all of it without WebGL or a network, on the fakes, and check an adapter of your own against the same contract suite as the fake.

**Your own colours, checked.** `createThemeStylesheet` gives the interface your colours for its 14 colour roles, in light and dark, and refuses a theme that falls below WCAG 2.2 AA. `checkThemeContrast` tells you why. The [theming guide](https://github.com/MapCairn/mapcairn/blob/main/docs/guides/extending.md#theme-the-sdk-with-your-own-colours) walks through it.

**English, Afrikaans, and your language.** Every word of the interface is looked up by key in a message catalogue. The SDK ships British English and the reference site adds Afrikaans. A host can supply a catalogue for any other language, written left to right or right to left, and the layout mirrors to match. The [translation guide](https://github.com/MapCairn/mapcairn/blob/main/docs/guides/translate-the-sdk.md) says what the SDK supplies and what a host supplies.

**Directions, through a routing provider you choose.** Routes and travel-time areas go through a `RoutingProvider` that the host passes in. The SDK ships none and carries no provider's terms. The playground uses the public Valhalla server run by the FOSSGIS community, a shared service for light use under its own usage terms, with no promise that it stays up. A commercial or busy site should run its own Valhalla or pay for a routing service. [Add a routing provider](https://github.com/MapCairn/mapcairn/blob/main/docs/guides/extending.md#add-a-routing-provider) has the details.

**Accessible.** WCAG 2.2 AA is the target, in both themes. Every gesture has a keyboard or single-tap equivalent, focus is always visible, and changes on the map are announced to screen readers through one live region. Automated accessibility checks run on every pull request.

**Private by default.** The SDK has no accounts and no tracking. Apart from the basemap, nothing is requested until a person asks: a layer loads when it is turned on, a search when it is submitted, an address or a route when one is asked for. Search suggestions are the one exception, and only if the host turns them on, because they send the text typed so far. The panels that tell people what is sent take the host's own words. The reference site has no tracking beyond cookieless page views, and [its privacy policy](https://github.com/MapCairn/mapcairn/blob/main/PRIVACY.md) says plainly what each provider receives. Place search and routing receive the site's address as the referrer, because their terms ask for one, and the map's tile requests carry it too.

**Open source.** MapCairn is licensed under AGPL-3.0-only, an open-source licence that allows commercial use. If you distribute an app that includes the SDK, including by serving it to people's browsers, you must offer them the corresponding source of the code you combine with the SDK and serve with it, under the same licence. If you modify the SDK and let people interact with your modified version over a network, you must offer them its corresponding source. [What the licence means for your project](https://github.com/MapCairn/mapcairn/blob/main/docs/guides/licence.md) explains it in plain words. Every production dependency of the SDK packages has a permissive licence, and the lint checks that on every change.

**Where it stands.** `0.1.0` is for early adopters. While the version starts with `0.`, a minor release can contain a breaking change to the public API and a patch release is not meant to, so a `^0.1.0` range takes patch releases but not the next minor release. Each release's notes name the breaking changes it finds, and [what counts as the public API](https://github.com/MapCairn/mapcairn/blob/main/docs/guides/public-api.md) says what is covered. Some things are not here yet: there is no generated API reference site, so the guides and the type declarations are what you read; no map engine but MapLibre; no tilt, terrain or 3D buildings; no mounting without React; no clustering of dense points and no offline use. The [capability matrix](https://github.com/MapCairn/mapcairn/blob/main/docs/guides/capability-matrix.md) lists what MapCairn has, partly has and lacks.

**Where to ask, report and help.** Ask a question in [Discussions](https://github.com/MapCairn/mapcairn/discussions), and report a bug in the [issue tracker](https://github.com/MapCairn/mapcairn/issues). Report a security problem privately, as [`SECURITY.md`](https://github.com/MapCairn/mapcairn/blob/main/SECURITY.md) explains, not in an issue. To contribute, [`CONTRIBUTING.md`](https://github.com/MapCairn/mapcairn/blob/main/CONTRIBUTING.md) has the checks and conventions, and a first pull request asks you to agree to the [contributor licence agreement](https://github.com/MapCairn/mapcairn/blob/main/CLA.md).

### Thanks

Thank you for reading this far and for giving MapCairn a try. If it helps you put a useful map in front of the public, tell us about it in Discussions: that is how the next release gets better.

## 0.1.0-rc.3 (2026-11-21)

### What is new

This is the release where one install gets you a real map. Until now the four packages gave you the interface around a map, and the MapLibre adapter that draws the map itself lived inside the reference site for you to copy. Two new packages change that, and every package in the set is now at `0.1.0-rc.3`.

**`@mapcairn/sdk`, the front door.** It re-exports `@mapcairn/core`, `@mapcairn/map`, `@mapcairn/react` and `@mapcairn/theme` from one name, so an app installs one package and imports from one place. `@mapcairn/sdk/styles.css` brings the theme tokens and the interface styles in one line. The four packages are still published on their own, for a host that wants only one of them, and the subpaths `@mapcairn/sdk/core`, `@mapcairn/sdk/map`, `@mapcairn/sdk/react` and `@mapcairn/sdk/theme` reach each of them. ([#564](https://github.com/MapCairn/mapcairn/pull/564), [#568](https://github.com/MapCairn/mapcairn/pull/568))

**`@mapcairn/adapter-maplibre`, the MapLibre adapter as a package.** `createMapLibreMapAdapter` is the adapter the reference site runs on, moved out of the site and published, so you no longer copy a folder to draw a map. It takes `maplibre-gl` as a peer dependency, so the engine and its version are yours to choose, and `core`, `map`, `react` and `theme` still carry no map engine at all. The adapter makes no request until the map is given a basemap, and it has no basemap or provider of its own. Its engine styles come in through `@mapcairn/adapter-maplibre/styles.css`, or through the umbrella's stylesheet. ([#580](https://github.com/MapCairn/mapcairn/pull/580), [#583](https://github.com/MapCairn/mapcairn/pull/583))

**A real map from one install.** With the umbrella, the quickstart is two imports and a worker URL:

```ts
import { createFakeServices } from "@mapcairn/sdk";
import { createMapLibreMapAdapter } from "@mapcairn/sdk/adapter-maplibre";
```

The adapter is at the subpath `@mapcairn/sdk/adapter-maplibre`, not at the root, so an app that never imports it does not pull the engine into its bundle. The measured client bundle of an app that imports only the root has no module of `maplibre-gl` in it. Because the umbrella lists `maplibre-gl` as a required peer, install it next to `react` and `react-dom`: `npm install @mapcairn/sdk@next react react-dom maplibre-gl`. The README and the "Show a real map" section of `docs/guides/extending.md` walk through it, and `docs/guides/content-security-policy.md` says what `worker-src` needs. ([#583](https://github.com/MapCairn/mapcairn/pull/583), [#585](https://github.com/MapCairn/mapcairn/pull/585))

**You say where the engine's worker lives.** The adapter no longer imports the engine's worker file itself, because that import only works in one bundler. You pass `loadWorkerUrl`, a function that resolves to the URL of `maplibre-gl/dist/maplibre-gl-worker.mjs` as your app serves it. With Vite that is a `?worker&url` import. The reference site does exactly this, and a failed load shows up as a normal map load failure and is tried again on the next mount. ([#579](https://github.com/MapCairn/mapcairn/pull/579))

**How this candidate was published.** `@mapcairn/adapter-maplibre` and `@mapcairn/sdk` are uploaded by the maintainer for this candidate, so they carry no provenance statement, as `0.1.0-rc.1` carried none. The other four are published by the workflow with provenance, as `0.1.0-rc.2` was. Install all of them under `@next`.

#### @mapcairn/core

**Fit a wide feature on the right side of the world.** `boundsOfPaths` boxes the rings and lines of a shape using every vertex and every edge between them, each edge taken the short way round. A polygon or a line wider than half the globe, with only a few vertices, is now fitted where it really is and not on the far side of its biggest gap. A shape that covers every longitude gets the whole span, and `featureBounds` in `@mapcairn/map` uses it. ([#582](https://github.com/MapCairn/mapcairn/pull/582))

**Query layers across the antimeridian.** A query layer used to ask its provider for a window clamped to the edge of the map, so a view that straddled the 180th meridian got a box that was too narrow or in the wrong place. `queryWindow` now gives such a view a window across the line, `queryBoxes` splits it into the part west of 180 and the part east of -180, `feedUrls` returns one URL for each part, and `decodeFeeds` joins the answers, keeping a feature that sits on the line once. Every other view still sends one request. A view across the line sends two, and if either fails the layer shows its error with no partial result. The URL template, the limit and the provider are the same, so nothing new is requested from anyone. ([#581](https://github.com/MapCairn/mapcairn/pull/581))

### What got better

**Bounds that cross the antimeridian.** `boundsOfPoints` takes the short way round the globe. Points at 179 and -179 give a box from 179 to 181, not one the width of the world. Routes and reachable areas in Directions fit the short way too, and the map centre is always reported between -180 and 180. ([#550](https://github.com/MapCairn/mapcairn/pull/550))

**Releases you can check.** The packages are published by the project's release workflow with provenance, from the same files the GitHub Release holds. The workflow now waits up to about ten minutes for the registry to show each version, reads the registry package by package so one new package does not hold back the others, and `release:verify-published` can compare what the registry holds with the attested tarballs. The project also has a check that an app which installs only `@mapcairn/sdk` draws a real map in a browser under a strict Content Security Policy. It runs in CI and is part of preparing a release. ([#549](https://github.com/MapCairn/mapcairn/pull/549), [#563](https://github.com/MapCairn/mapcairn/pull/563), [#578](https://github.com/MapCairn/mapcairn/pull/578), [#584](https://github.com/MapCairn/mapcairn/pull/584))

### What to change when you upgrade

**`feedUrl` throws for an area across the antimeridian.** It used to clamp the box to the edge of the world and so ask for the wrong area without saying so. Use `feedUrls`, which returns one URL for each part of the area, and `decodeFeeds` to join the answers. A view that does not cross the line behaves as before.

Before:

```ts
const url = feedUrl(definition, controls, Date.now(), area);
const feed = decodeFeed(definition, await (await fetch(url)).json(), decoders);
```

After:

```ts
const urls = feedUrls(definition, controls, Date.now(), area);
const raws = await Promise.all(urls.map(async (url) => (await fetch(url)).json()));
const feed = decodeFeeds(definition, raws, decoders);
```

**A bounding box can have `east` past 180.** For points on both sides of the antimeridian, `boundsOfPoints`, `routeBounds` and the new `boundsOfPaths` return `west` inside -180 to 180 and `east` beyond 180, and a longitude outside the range is wrapped, not clamped. Code that assumed `east` is never above 180 must read the width as `east - west`, which is how the fit helpers already do it.

Before:

```ts
const bounds = boundsOfPoints([{ lat: 0, lng: 179 }, { lat: 0, lng: -179 }]);
// west -179, east 179: a box as wide as the world
```

After:

```ts
const bounds = boundsOfPoints([{ lat: 0, lng: 179 }, { lat: 0, lng: -179 }]);
// west 179, east 181: a box two degrees wide
```

**If you copied the reference site's MapLibre adapter.** Earlier candidates pointed you at the adapter's source in the reference site to copy. It now lives in `@mapcairn/adapter-maplibre`, whose only public names are `createMapLibreMapAdapter`, its options type, `TILE_LAYER_SLOW_MS` and the stylesheet. The copied code took a `workerCacheKey` and imported the worker file inside the adapter. Install the package and pass `loadWorkerUrl` instead. The adapter's class and loader are not exported, so build the adapter through the factory. None of this was ever part of a published package, so no installed version of the four packages changes.

Before:

```ts
// copied from the reference site's source
const adapter = createMapLibreMapAdapter({ workerCacheKey });
```

After:

```ts
import { createMapLibreMapAdapter } from "@mapcairn/sdk/adapter-maplibre";

const adapter = createMapLibreMapAdapter({
  loadWorkerUrl: async () => {
    const worker = await import(
      "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"
    );
    return worker.default;
  },
});
```

## 0.1.0-rc.2 (2026-11-20)

### What is new

This release candidate has the same code as `0.1.0-rc.1`: nothing in `@mapcairn/core`, `@mapcairn/map`, `@mapcairn/react` or `@mapcairn/theme` has changed. What is new is how it reaches you. `0.1.0-rc.1` was published by hand. This one is published by the project's own release workflow from the same commit it was built on, and the tarballs on the GitHub Release are the files that go to the registry. ([#436](https://github.com/MapCairn/mapcairn/issues/436))

If you already use `0.1.0-rc.1`, there is nothing to change and nothing to gain in how the packages behave. If you would rather install what the workflow published, add `@next` to the package names as before.

The API is still settling, so a breaking change can land before `0.1.0`, and the changelog will list each one.

## 0.1.0-rc.1 (2026-11-20)

### What is new

This is the first release of the four MapCairn SDK packages: `@mapcairn/core`, `@mapcairn/map`, `@mapcairn/react` and `@mapcairn/theme`. It is a release candidate, meant for early adopters. The packages are tested and documented, and the public API is still settling, so a breaking change can still land before 0.1.0. When one does, it will be listed under "What to change when you upgrade" with a Before and an After. The four packages share one version. They are ESM only, so a TypeScript project needs `moduleResolution` set to `node16`, `nodenext` or `bundler`, and React 19 is a peer dependency of the two packages that use it.

**A map interface you can mount in a React app.** `@mapcairn/map` supplies everything around a MapLibre map: a search box, zoom and compass controls, a bottom sheet that becomes a side panel on wide screens, a layers panel with keys and feature cards, and a settings panel. Import `@mapcairn/theme/tokens.css` and `@mapcairn/map/styles.css`, and your app needs no vanilla-extract plugin. The `examples/embed` app in the repository shows the whole thing working from the packages' public entry points only. ([#455](https://github.com/MapCairn/mapcairn/pull/455), [#17](https://github.com/MapCairn/mapcairn/pull/17))

**Test your map interface without a browser.** Every service the interface talks to (search, routing, geolocation, storage, the clipboard, link state, layers and the map engine) sits behind a small interface in `@mapcairn/core`, and each has an in-memory fake. `createFakeServices()` gives you all of them, and the shared contract suites let you check an adapter of your own against the same rules the fakes pass.

**Search.** People can search for a place by name, or by typing its coordinates, which the SDK reads with the digits, minus signs and separators of other languages. Suggestions as you type are off until your app turns them on, and then they use a provider you choose. ([#14](https://github.com/MapCairn/mapcairn/pull/14), [#68](https://github.com/MapCairn/mapcairn/pull/68), [#389](https://github.com/MapCairn/mapcairn/pull/389))

**Measuring and drawing.** People can measure distances and areas, and draw and edit points, lines and polygons. Shapes can be imported and exported as GeoJSON, CSV and WKT, with a choice of axis order for WKT, and they travel in the shared link along with the view, the basemap and the layers. Very small shapes survive the round trip, and a WKT geometry that cannot be used is skipped while the rest is read. ([#16](https://github.com/MapCairn/mapcairn/pull/16), [#83](https://github.com/MapCairn/mapcairn/pull/83), [#284](https://github.com/MapCairn/mapcairn/pull/284), [#200](https://github.com/MapCairn/mapcairn/pull/200))

**Open data layers written as data.** A layer is one definition: a feed, raster or vector tiles, a heatmap, or a query for what is in view. The SDK draws it and builds its key, its card, its list and its credit, and validates the definition. Layers stay off until a person turns them on, and a runtime catalogue can add or replace layers while the map is open. People can tap to ask a raster layer what is at a place, and `MapView` calls the `onIdentifyKey` handler your app supplies when the `I` key is pressed. People can also turn every layer off at once with an Undo. A tile layer that is slow, or has no imagery for the chosen date, says so. ([#130](https://github.com/MapCairn/mapcairn/pull/130), [#145](https://github.com/MapCairn/mapcairn/pull/145), [#103](https://github.com/MapCairn/mapcairn/pull/103), [#202](https://github.com/MapCairn/mapcairn/pull/202), [#65](https://github.com/MapCairn/mapcairn/pull/65))

**Selecting features.** `useFeatureSelection` keeps a selection of features for the interface, and the core package has the port and an in-memory store behind it, so a selection can be tested like everything else. ([#132](https://github.com/MapCairn/mapcairn/pull/132), [#138](https://github.com/MapCairn/mapcairn/pull/138))

**Words in your own language, in either direction.** All of the interface's text is looked up by key in a message catalogue, so you can translate or replace it. English ships with the SDK, and the reference site adds Afrikaans as a worked example. You can also translate your own layer templates, unit symbols, coordinate words and layer labels, and a catalogue check lists the keys you have not translated yet. The page direction follows the language tag, plural forms, numbers and days follow the language, and coordinates and names stay readable inside right-to-left text. ([#257](https://github.com/MapCairn/mapcairn/pull/257), [#267](https://github.com/MapCairn/mapcairn/pull/267), [#364](https://github.com/MapCairn/mapcairn/pull/364), [#351](https://github.com/MapCairn/mapcairn/pull/351), [#391](https://github.com/MapCairn/mapcairn/pull/391))

**Accessibility and privacy by default.** The target is WCAG 2.2 AA in the light and dark themes, every gesture has a keyboard or single-tap equivalent, and announcements go through one live region. Apart from the basemap, nothing is requested until a person asks, and the SDK has no accounts and no tracking. The panels that say what is sent to a provider take your wording, with neutral defaults that name no provider.

**A public API that is written down.** The packages come with committed API reports, and `docs/guides/public-api.md` says what counts as public: anything without a tag is public, `@beta` may change in a minor release, and `@internal` is unsupported. A light sweep before this release took the clearly internal exports out of the public surface. The names of the generated CSS custom properties are not public. ([#461](https://github.com/MapCairn/mapcairn/pull/461), [#504](https://github.com/MapCairn/mapcairn/pull/504))

#### @mapcairn/theme

**Your own colours, with the contrast checked.** `checkThemeContrast` takes a proposed colour override for the 14 interface roles and reports how it measures against WCAG 2.2 AA over the worst-case map backdrops. `createThemeStylesheet` turns an override into a stylesheet scoped to a selector you own, or refuses a theme that falls below AA. High-contrast and forced-colours modes keep the SDK's own values. Tooltips, which are drawn outside the page tree, take the colours of your scope too. ([#463](https://github.com/MapCairn/mapcairn/pull/463), [#477](https://github.com/MapCairn/mapcairn/pull/477), [#519](https://github.com/MapCairn/mapcairn/pull/519))

#### @mapcairn/react

**Tools for AI agents on the page.** `useModelContextTool` registers a WebMCP tool for as long as a component is mounted, and `useReadingDirection` and `useLatestRef` are there for the cases the other hooks do not cover.

### What got better

**Your own styles win over the SDK's.** The recipes behind `Surface`, `Button`, `IconButton`, `Chip` and `ListRow` now sit in a lower cascade layer, so a class of yours on one of them wins whatever the stylesheet order. ([#506](https://github.com/MapCairn/mapcairn/pull/506))

**Controls that keep still.** The credits button, scale, coordinates and map key in the bottom corners now move only when a toolbar or banner would actually cover them, rather than whenever something opens in the middle. The credits button is also legible over a light map. ([#488](https://github.com/MapCairn/mapcairn/pull/488), [#493](https://github.com/MapCairn/mapcairn/pull/493))

**A size limit on every answer.** Layer sources read a feed, query or detail response with a 4 MiB limit and refuse a larger one, and the reference site's place search, suggestions and routing adapters do the same at 256 KiB, 256 KiB and 2 MiB. A refused answer shows the usual error state, and a host can set its own limit on each adapter it creates. The contract suites for search, suggestions and routing require an adapter to hold its limit. ([#526](https://github.com/MapCairn/mapcairn/pull/526), [#529](https://github.com/MapCairn/mapcairn/pull/529))

**Offline, said once.** `DevicePreferences` reports whether the device is online, and the reference site says so once when it is not, without making a request to find out. ([#447](https://github.com/MapCairn/mapcairn/pull/447))

**Type that suits the script.** Letter spacing and line height adjust for non-Latin scripts. ([#380](https://github.com/MapCairn/mapcairn/pull/380))

**One set of types across entry points.** A type you import from `@mapcairn/core` and one you import from `@mapcairn/core/contracts` is the same declaration, so code that names a type from both sees one. ([#522](https://github.com/MapCairn/mapcairn/pull/522))
