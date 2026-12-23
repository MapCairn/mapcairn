---

title: Choose a basemap
sidebar_label: Choose a basemap
description: Let people pick a basemap, show its credits, offer only the basemaps you want and choose one from your page.
---

# Choose a basemap

Give the map from [Get started](../get-started.md) a basemap picker, change which basemaps it offers, and choose one from your own page.

The code uses [`BASEMAPS`](../api/core/BASEMAPS.md), [`createBasemapCatalogue`](../api/core/createBasemapCatalogue.md) and the element's [`MapHandle`](../api/map/MapHandle.md).

## What a basemap is

A basemap is a `BasemapDefinition`: an id, a name and a source, which is a vector style, raster tiles or a hybrid of both. The SDK's built-in list, [`BASEMAPS`](../api/core/BASEMAPS.md), holds Bright, Liberty, Fiord, Dark and Positron from OpenFreeMap, Colorful from VersaTiles and a raster Streets map from OpenStreetMap. These are public servers that the visitor's browser asks directly, so read each provider's terms before you ship one. The adapter asks for nothing until a map draws, and then only for the basemap on screen.

## The picker and the credits

Name the `layers` tool and the sheet that Layers opens starts with a short "Map style" row, above the layers, that says which basemap is showing, such as "Bright". Press it and it opens to every basemap, as tiles with the one on screen marked. The Flat and Globe switch is on a line of its own under the row, always in view. The row starts closed. Once a basemap's provider is down, a note and "Try again" show under it, whether it is open or not. The credits the basemap's providers ask for are always on the map, in the credits button, so there is nothing to add. In `src/main.ts` from Get started, change the line that sets `tools` to `map.setAttribute("tools", "layers");`.
With no `basemap` attribute the element shows Bright in the light theme and Fiord in the dark theme with the built-in catalogue. After a person picks one in the sheet, their choice stays, is saved through `services.settings` and is written to the link through `services.url`. The picker's tiles are plain colour swatches, because the built-in definitions name no preview image; a definition of your own can name one in `thumbnail`. An id saved earlier that the catalogue no longer holds opens on the catalogue's default.

## Start on one basemap

Set the `basemap` attribute to a basemap's id to show it in every theme until a person chooses another. It is the page's choice, not a person's: where the link or the saved settings already name a basemap that is on offer, that one is shown instead. An id the catalogue does not hold is a `mapcairn-error` with a `MapCairnError` that lists the ids on offer.

```ts check
import type { MapCairnMapElement } from "@mapcairn/sdk";

export function startOnLiberty(map: MapCairnMapElement): void {
  map.setAttribute("basemap", "liberty");
}
```

A later change of the attribute changes the basemap on a map that is showing.

## Choose a basemap from your page

There are two ways to change the basemap after the map has drawn. `chooseBasemap(id)` does what a person does in Layers: the choice is saved and written to the link once the map has loaded the basemap, and one whose provider turns out to be down is undone. `update({ basemap: id })` on the handle, `map.map`, is the page's own choice and saves nothing. On the handle, an id the map does not offer throws a `MapCairnError`; on the element, `chooseBasemap` sends a `mapcairn-error` instead. The handle is `undefined` until the map has drawn, and `chooseBasemap` on the element does nothing until then. This function wires a `<select>` of your own to `chooseBasemap`:

```ts check
import type { MapCairnMapElement } from "@mapcairn/sdk";

export function wireBasemapSelect(
  map: MapCairnMapElement,
  select: HTMLSelectElement,
): void {
  select.addEventListener("change", () => {
    map.chooseBasemap(select.value);
  });
}
```

## Offer fewer basemaps

The picker lists what the catalogue holds. To offer a subset, give the element `basemaps`, a list of definitions. The first is the default in both themes. This one offers two:

```ts check
import { BASEMAPS, type MapCairnMapElement } from "@mapcairn/sdk";

export function offerTwoBasemaps(map: MapCairnMapElement): void {
  map.basemaps = BASEMAPS.filter(({ id }) => id === "bright" || id === "fiord");
}
```

To keep a different default for each theme, with Bright in light and Fiord in dark, build a catalogue with `createBasemapCatalogue` and give it as `services.basemaps` in place of `basemaps`. A basemap list is given once: with both, the element draws no map and sends a `mapcairn-error` that says which to remove.

```ts check
import {
  BASEMAPS,
  createBasemapCatalogue,
  type MapAdapterFactory,
} from "@mapcairn/sdk";
import { createBrowserServices } from "@mapcairn/sdk/browser-services";

const offered = BASEMAPS.filter(({ id }) => id === "bright" || id === "fiord");

export function servicesWithTwoBasemaps(createMapAdapter: MapAdapterFactory) {
  return createBrowserServices({
    createMapAdapter,
    basemaps: createBasemapCatalogue(offered, "bright", { dark: "fiord" }),
  });
}
```

`createBasemapCatalogue` throws, at start-up, if the list is empty, repeats an id or leaves out the default. The element reports the same mistakes in `basemaps` as a `mapcairn-error`.

## Add a basemap of your own

A definition of your own is plain data. `id`, `name`, `source`, `minZoom`, `maxZoom`, `attribution` and `appearance` are required. A plain-string `name` is shown as written and is not translated; only a `HostText` (`{ key, text }`, looked up in `MessageCatalogue.definitionTexts`) or a `MessageKey` is. A basemap's credit is `{ text, href }`, the same shape a data layer's credit has (`AttributionEntry`). This one is a raster basemap, offered beside the SDK's own:

```ts check
import {
  BASEMAPS,
  type BasemapDefinition,
  type MapCairnMapElement,
} from "@mapcairn/sdk";

const surveyMap: BasemapDefinition = {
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

export function offerSurveyMap(map: MapCairnMapElement): void {
  map.basemaps = [...BASEMAPS, surveyMap];
}
```

[Extending MapCairn](../guides/extending.md#add-a-basemap) lists the other things a new basemap needs, and [Content Security Policy](../guides/content-security-policy.md) says which origins a strict policy needs for it.

## When it goes wrong

A basemap can fail to load, and a provider can be down. The element says so itself, and your page has nothing to wire:

- A basemap that cannot be loaded, or whose provider is down, is said in a message over the map, "That basemap could not be loaded." or "{name} is not available right now." When there is a basemap to go back to, the message has a Use previous basemap button; dismissing it does the same. The map keeps drawing the basemap it had, or the theme's default when it could not start. A failed basemap is never saved or written to the link.
- The picker shows the failed basemap until the person goes back or dismisses the message. When a basemap's provider is down, the picker disables its tile for five minutes, or until it draws again.

The picker cannot be empty, because a catalogue needs at least one basemap, and a list that is built wrong is a `mapcairn-error` that [Troubleshooting](../troubleshooting.md) explains.

## Related

- [Extending MapCairn](../guides/extending.md#add-a-basemap) says how to define a basemap of your own.
- [Troubleshooting](../troubleshooting.md) lists the messages a failed basemap logs.
- [Add a data layer](add-a-layer.md) draws data over the basemap you chose.
