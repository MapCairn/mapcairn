// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import "@mapcairn/sdk/styles.css";
import "./page.css";
import {
  type BasemapDefinition,
  createFakeServices,
  defineMapCairnElement,
  type MapCairnMapElement,
  mapOverlayTokens,
} from "@mapcairn/sdk";
import { createMapLibreMapAdapter } from "@mapcairn/sdk/adapter-maplibre";

// An app that names only the umbrella: the map element's definition from its
// root and the engine adapter from its subpath. The page gives the element its
// services only when the button is pressed, so a check can see that nothing
// was requested before then.

const BASEMAP: BasemapDefinition = {
  id: "browser-check",
  name: "Browser check",
  source: { kind: "vector", styleUrl: import.meta.env.VITE_STYLE_URL },
  minZoom: 0,
  maxZoom: 22,
  attribution: [],
  appearance: "light",
};

/** The worker file, from Vite's own worker URL import, on the page's origin. */
async function loadWorkerUrl(): Promise<string> {
  const worker = await import(
    "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"
  );
  return worker.default;
}

function drawMap(parent: HTMLElement): void {
  defineMapCairnElement();
  const map = document.createElement("mapcairn-map") as MapCairnMapElement;
  map.id = "browser-check-map";
  map.setAttribute("latitude", "0");
  map.setAttribute("longitude", "0");
  map.setAttribute("zoom", "2");
  map.basemaps = [BASEMAP];
  map.services = createFakeServices({
    createMapAdapter: () => createMapLibreMapAdapter({ loadWorkerUrl }),
  });
  parent.append(map);
}

const root = document.getElementById("root");
if (root === null) {
  throw new Error("The page has no #root element.");
}

const button = document.createElement("button");
button.type = "button";
button.textContent = "Draw the map";

// What the engine container's background must resolve to.
const probe = document.createElement("div");
probe.dataset.testid = "background-probe";
probe.hidden = true;
probe.style.backgroundColor = mapOverlayTokens.background;

const slot = document.createElement("div");
slot.className = "map-slot";

button.addEventListener("click", () => drawMap(slot), { once: true });
root.append(button, probe, slot);
