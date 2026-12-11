// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import "@mapcairn/sdk/styles.css";
import "./page.css";
import {
  type BasemapDefinition,
  createFakeServices,
  defineMapCairnElement,
  type MapCairnMapElement,
} from "@mapcairn/sdk";
import { createMapLibreMapAdapter } from "@mapcairn/sdk/adapter-maplibre";
import { TOOLS } from "./tools";

/** What the check reads back from the page. */
interface Reports {
  /** The reason of each `mapcairn-error` the element sent. */
  errors: string[];
}

declare global {
  interface Window {
    __reports: Reports;
  }
}

window.__reports = { errors: [] };

const BASEMAP: BasemapDefinition = {
  id: "chunk-check",
  name: "Chunk check",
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

const slot = document.getElementById("slot");
if (slot === null) {
  throw new Error("The page has no #slot element.");
}

defineMapCairnElement();
const map = document.createElement("mapcairn-map") as MapCairnMapElement;
map.setAttribute("latitude", "0");
map.setAttribute("longitude", "0");
map.setAttribute("zoom", "2");
map.setAttribute("tools", TOOLS.join(" "));
map.basemaps = [BASEMAP];
map.addEventListener("mapcairn-error", (event) => {
  const { detail } = event;
  window.__reports.errors.push(
    "reason" in detail ? detail.reason : detail.kind,
  );
});
map.services = createFakeServices({
  createMapAdapter: () => createMapLibreMapAdapter({ loadWorkerUrl }),
});
slot.append(map);
