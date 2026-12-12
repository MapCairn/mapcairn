// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createMapLibreMapAdapter } from "@mapcairn/adapter-maplibre";
import { mountMapCairnWith } from "@mapcairn/map";
import { embeddedWorkerUrl } from "./embeddedWorker";
import { bundleDefaults } from "./services";
import type { MapCairnOptions, MapHandle } from "./types";

/** The bundle's defaults with the MapLibre adapter, which `mountMap` and the element draw with. */
export const BUNDLE_DEFAULTS = bundleDefaults(() =>
  createMapLibreMapAdapter({ loadWorkerUrl: embeddedWorkerUrl }),
);

/**
 * Draws a map in `element` and returns the handle to move, change and remove
 * it. Every option is optional: `mountMap(element)` draws a world map on the
 * built-in basemap, in the device's colour scheme, with zoom, a compass, the
 * credits and the scale. Name more in `tools`, and give `layers` and
 * `languages` as plain data. The element needs a height in CSS.
 *
 * @throws MapCairnError when called where there is no browser, when the
 *   element already holds a map, or when an option cannot be used. The message
 *   says what to change.
 * @example
 * ```ts
 * const map = mountMap(document.getElementById("map"));
 * map.on("viewchange", (view) => console.log(view.zoom));
 * map.destroy();
 * ```
 */
export function mountMap(
  element: HTMLElement,
  options: MapCairnOptions = {},
): MapHandle {
  return mountMapCairnWith(element, options, BUNDLE_DEFAULTS);
}
