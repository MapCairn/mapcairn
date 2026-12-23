// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { GlobalComponents } from "vue";

type MapInstance = InstanceType<GlobalComponents["mapcairn-map"]>;

export const props: MapInstance["$props"] = {
  latitude: -33.9,
  longitude: "18.4",
  zoom: 9,
  tools: "search draw commands",
  "region-id": "map",
  "main-landmark": true,
  theme: "dark",
  about: {
    heading: "About",
    text: "A map of the city.",
    link: { href: "https://example.org", label: "The city" },
  },
};

declare const emit: MapInstance["$emit"];

emit(
  "mapcairn-click",
  new CustomEvent("mapcairn-click", { detail: { lat: 1, lng: 2 } }),
);
emit(
  "mapcairn-view-change",
  new CustomEvent("mapcairn-view-change", {
    detail: { center: { lat: 1, lng: 2 }, zoom: 3, bearing: 0 },
  }),
);
emit(
  "mapcairn-notice-action",
  new CustomEvent("mapcairn-notice-action", { detail: { notice: "engine" } }),
);
emit("mapcairn-ready", new CustomEvent("mapcairn-ready"));

/** A handler that reads each event's `detail`, as a listener on `$el` does. */
export function listen(map: MapInstance["$el"]): void {
  map.addEventListener("mapcairn-click", (event) =>
    event.detail.lat.toFixed(2),
  );
  map.addEventListener("mapcairn-view-change", (event) =>
    event.detail.zoom.toFixed(2),
  );
  map.addEventListener(
    "mapcairn-feature-click",
    (event) => event.detail.hits.length,
  );
  map.addEventListener("mapcairn-error", (event) => event.detail.message);
  map.addEventListener(
    "mapcairn-notice-action",
    (event) => event.detail.notice,
  );
}
