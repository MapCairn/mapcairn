---

title: Draw and edit shapes
sidebar_label: Draw and edit shapes
description: Add the draw tool to the map element so people can place points, lines, areas and circles, edit them, and export them.
---

# Draw and edit shapes

Let people draw on the map from [Get started](../get-started.md): clicks become the corners of a shape, which has handles to edit it, with a toolbar and a list of shapes that offers undo, delete and export.

The code names the `draw` tool of the `<mapcairn-map>` element. This page describes the element, which is in `0.3.0`.

## Add the tool

The draw tool is one name in `tools`, and needs no provider. Create `src/draw.ts` with this. It has its own `createMap`, with the draw tool where Get started has the search box:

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

export function createMap(): MapCairnMapElement {
  defineMapCairnElement();
  const map = document.createElement("mapcairn-map") as MapCairnMapElement;
  map.setAttribute("latitude", "-33.92");
  map.setAttribute("longitude", "18.42");
  map.setAttribute("zoom", "13");
  map.setAttribute("tools", "draw");
  map.services = createFakeServices({ createMapAdapter });
  return map;
}
```

Now change `src/main.ts`. Delete `createMapAdapter` and `createMap`, and the imports only they used, then add this import. The rest of the file stays as it is in Get started:

```ts no-check
import { createMap } from "./draw";
```

A "Draw" button joins the bar of buttons. It opens the toolbar and the map takes clicks as the corners of a shape. The toolbar's Shapes button opens a sheet of its own that lists the shapes.

## What people can do

The toolbar chooses the kind of shape: Line, Area, Circle or Point. While you draw a line or an area, the toolbar shows its length or area, so Draw is also the tool for measuring. A click or tap on the map adds a corner to the shape being drawn, and "Finish" completes it and selects it for editing. A selected shape shows handles at its corners and midpoints that can be dragged, and dragging a midpoint adds a corner. Choosing a shape, by tapping its outline on the map or from the list, selects it and sets the toolbar's kind to match, and a tap on a finished shape opens Draw on it even when the tool is closed. That tap takes the shape before any layer feature under it, so to look at the feature, tap beside the shape. It does nothing to a panel that is open (Layers, Settings, search or a pin's card): the tap goes to the layers as before. With no pointer, press the Draw button, then Shapes, and choose the shape in the list. Draw opens in Line, so the first shape you draw is a line unless you choose another kind. The toolbar also has Add point and Undo buttons with their words beside the icon, redo and delete, and a Shapes button beside the name and measures that opens the list of shapes. The Finish or Done button stays at the foot of the toolbar, and everything above it scrolls when the screen is short.

Every action has a keyboard form. The arrow keys move a selected point, and hold Shift for a larger step. The toolbar's "Add point at map centre" button adds a corner at the centre of the map for anyone who cannot place one by pointing. The keyboard shortcuts, the draw ones included, are listed under Keyboard in Help, which is part of Settings, so name the `settings` tool to offer it.

The measure of each shape, in the person's units, shows in the list of shapes, and changes are announced to screen readers. The list of shapes has the buttons to download them as GeoJSON, CSV or WKT, to copy a link that carries them, and to import a GeoJSON, GPX, KML, CSV or WKT file. Escape steps back one level: it drops the shape being drawn first, then closes the tool.

Shapes stay on the map when the tool closes, and a shape that was not finished goes. Nothing stores them: a change that draws the map again, such as a new `tools`, `label` or `services`, drops them.

## What you provide

Export, copy and import use services you give the element. The file saver, the clipboard and the file opener are three of them, and the link that carries shapes is built by `services.url`. The fakes in Get started do not write real files, so Export gives the person nothing and Import waits for a file that never comes. A host that supplies its own adapters does better. Without a `fileOpener` the Import button is not shown. [Extending MapCairn](../guides/extending.md) lists the ports, the interfaces the SDK defines for what lies outside them.

## When it goes wrong

- **The list of shapes is empty.** It says "Nothing drawn yet. Choose Draw on the map to start." The toolbar says "Nothing to export yet. Finish a shape first." when no shape is finished.
- **A shape is not valid.** While a person draws, the toolbar says what is wrong, for example "The edges cross each other. Move a point so they do not, then finish." or "Tap a second point to set the circle's radius." A circle's radius is limited to 10,000 km. A shape that is not finished, or not valid, is listed as unfinished and left out of every export.
- **An import file cannot be used.** A refusal says why: "The file is empty.", "This is not GeoJSON, GPX, KML, WKT or a CSV of shapes from this map.", "The WKT could not be read, so none of the file was imported.", or that the file is too large or holds too many shapes or points. A file that is partly usable imports what it can and says what it skipped, such as "2 skipped: 1 with edges that cross, 1 with too few points."
- **Export and import need services you supply.** As [What you provide](#what-you-provide) says.

## Related

- [Extending MapCairn](../guides/extending.md#add-an-adapter) says how to supply an adapter for a port, such as the file opener, and check it with the port's contract suite.
- [Troubleshooting](../troubleshooting.md) lists the messages from the map when it cannot start.
- [Add a data layer](add-a-layer.md) puts data under the shapes people draw.
