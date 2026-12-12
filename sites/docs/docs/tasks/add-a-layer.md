---

title: Add a data layer
sidebar_label: Add a data layer
description: Describe a raster tile layer as data, give it to the map element and turn it on from Layers or from your page.
---

# Add a data layer

Add a raster tile layer to the map from [Get started](../get-started.md): defined as data, listed in Layers with a switch and an opacity control, turned on from a button of your own too, with its credit in the corner of the map.

The code uses the [`TileLayerDefinition`](../api/core/TileLayerDefinition.md) type, [`emptyLayerCatalogue`](../api/core/emptyLayerCatalogue.md) and the element's [`layersState`](../api/map/MapLayersState.md) and `setLayerEnabled`. This page describes the element, which is in `0.3.0`.

## What a layer is

A layer is data, not code: a definition with an id, a name, a source, the credit and what the person can adjust. Nothing in the SDK names a layer or a provider. The browser asks the provider directly, and only after the layer is turned on, so a layer that is never switched on costs nothing.

There are tile, feed, vector tile, heatmap and query layers. A tile layer is the simplest and is the one used here; [Layer definitions](../guides/layer-definitions.md) shows the other kinds, with a definition for each.

## Define the layer and give it to the map

Create `src/layers.ts` with this. It has its own `createMap`, which names the `layers` tool, the sheet where layers are listed, in place of the search box from Get started. The tile address is a placeholder: use the address of tiles you may use, and read the provider's terms first.

```ts check
/// <reference types="vite/client" />
import {
  createFakeServices,
  defineMapCairnElement,
  emptyLayerCatalogue,
  type MapCairnMapElement,
  type TileLayerDefinition,
} from "@mapcairn/sdk";
import { createMapLibreMapAdapter } from "@mapcairn/sdk/adapter-maplibre";

const OVERLAY: TileLayerDefinition = {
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
    maxzoom: 12,
  },
};

const createMapAdapter = () =>
  createMapLibreMapAdapter({
    loadWorkerUrl: async () => {
      const worker = await import(
        "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"
      );
      return worker.default;
    },
  });

export function createMap(): MapCairnMapElement {
  defineMapCairnElement();
  const map = document.createElement("mapcairn-map") as MapCairnMapElement;
  map.setAttribute("latitude", "-33.92");
  map.setAttribute("longitude", "18.42");
  map.setAttribute("zoom", "9");
  map.setAttribute("tools", "layers");
  map.services = createFakeServices({
    layers: emptyLayerCatalogue,
    createMapAdapter,
  });
  map.layers = [OVERLAY];
  return map;
}
```

Now change `src/main.ts`. Delete `createMapAdapter` and `createMap`, and the imports only they used, then add this import. The rest of the file stays as it is in Get started:

```ts no-check
import { createMap } from "./layers";
```

The element checks every definition when it draws and refuses the list with one `mapcairn-error` that lists each problem, prefixed with the layer's id, so a mistake in a definition shows at once and does not wait for someone to turn the layer on. A list of layers is given once: `createFakeServices` makes a layer catalogue of its own, and the element will not take plain `layers` as well, so the code passes `emptyLayerCatalogue` as `services.layers`, which counts as no catalogue.

## Turn it on

Layers appear in the sheet that Layers opens, each with a switch, a legend and the controls its definition names. Every layer starts off. Open Layers, turn on "Example overlay" and the overlay draws over the basemap. Its opacity control is in the same list.

The page can turn a layer on or off too, as the switch does. `setLayerEnabled(id, enabled)` is on the element, and does nothing until the element has drawn its map. `layersState` is a store of which layers the map offers and whether each is on; read it with `getState()` and listen with `subscribe(listener)`. This function keeps a button of your own in step with one layer and turns the layer on or off when the button is pressed:

```ts check
import type { MapCairnMapElement } from "@mapcairn/sdk";

export function wireLayerButton(
  map: MapCairnMapElement,
  layerId: string,
  button: HTMLButtonElement,
): void {
  const isEnabled = () =>
    map.layersState.getState().layers.find(({ id }) => id === layerId)
      ?.enabled ?? false;
  const showState = () => {
    const listed = map.layersState
      .getState()
      .layers.some(({ id }) => id === layerId);
    button.disabled = !listed;
    button.textContent = isEnabled() ? "Hide the layer" : "Show the layer";
  };
  map.layersState.subscribe(showState);
  showState();
  button.addEventListener("click", () => {
    map.setLayerEnabled(layerId, !isEnabled());
  });
}
```

Call it with `wireLayerButton(map, "example-overlay", button)` for a button on your page.

The store belongs to the element and stays the same object across redraws, so subscribe once. Its `catalogue` is `loading`, with no layers, while the element has no map drawn, and its listeners are told when a map comes and goes. That is why the button is disabled until the layer is listed.

The layer's credit joins the basemap's in the map credits when the layer is on, and goes when it is turned off.

## Layers from a server

A layer list can be a function that loads the definitions, `(context) => Promise<readonly LayerDefinition[]>` (`LayersLoader`), in place of the list itself. The function may take no parameter. `context.signal` is an `AbortSignal` that fires when the map is destroyed: pass it to `fetch` so a request nobody waits for is cancelled. One it cannot load, or a definition in what it returns that is not valid, is sent as a `mapcairn-error` and the rest are kept. A feed, query or heatmap layer, and a tile layer with an `identify` block, also need `services.layerSource` to load what they show. [Extending MapCairn](../guides/extending.md#supply-layers-at-runtime) describes a catalogue that reads its definitions from a server and leaves out one that fails.

## Before you publish

A layer's origin must be allowed by your Content Security Policy: tile origins in `connect-src` and `img-src`, feeds in `connect-src`. [Content Security Policy](../guides/content-security-policy.md) says how. Name the provider in your privacy notice, because the visitor's browser contacts it.

## When it goes wrong

A layer is requested only after it is turned on, so a failure shows only then. The browser asks the provider directly, and the SDK tracks what comes back, and shows it under the layer's switch:

- **A tile layer that is slow or fails.** A layer's status is `on` until the map reports that it is still waiting for its first tile, when it becomes `tiles-slow`, and `tiles-unavailable` when none of its tiles loaded. Either clears when a tile loads later, or the layer is turned off. The sheet says "Still waiting for imagery. The provider may be slow." and then "Could not load. Check your connection." `layersState` carries the same status names for a page that wants to say something of its own.
- **A feed layer that fails.** The status reads "Could not load. Check your connection." when the network failed, "Could not load. You are offline." when the visitor is offline, "Could not load: access was refused." for a 401 or 403, "Could not load: too many requests. Wait a moment." for a 429, "Could not load: the provider had a problem." for a 5xx, and "Could not load: the provider sent something unexpected." when the answer could not be read.
- **A layer with nothing to show.** A feed that decodes to no features says its definition's `emptyText`, after "Updated {time}."
- **A definition that is wrong.** The element draws no map and sends a `mapcairn-error` with every problem listed. [Troubleshooting](../troubleshooting.md) has an example.

The map and the other layers keep working while one layer fails.

## Related

- [Layer definitions](../guides/layer-definitions.md) shows the other kinds of layer, with a definition for each.
- [Troubleshooting](../troubleshooting.md) explains a layer definition that is refused.
- [Draw and edit shapes](draw-shapes.md) lets people add their own shapes over the layers.
