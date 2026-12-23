// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  isQueryLayer,
  isVectorTileLayer,
  type LayerDefinition,
} from "./definition";

/**
 * Whether a layer's definition has a zoom window, so the map's zoom is worth reporting to it.
 *
 * @internal
 */
export function hasZoomWindow(definition: LayerDefinition): boolean {
  const { minZoom, maxZoom } = zoomWindow(definition);
  return minZoom !== undefined || maxZoom !== undefined;
}

/**
 * Which way to zoom for a layer to show, and to which normalized zoom level.
 * `zoom-in` means the view is wider than the layer's minimum, and `zoom-out`
 * that it is closer than the layer's maximum.
 */
export type ZoomLimit =
  | { readonly kind: "zoom-in"; readonly level: number }
  | { readonly kind: "zoom-out"; readonly level: number };

/**
 * The zoom a layer's own definition asks for: a query layer's
 * `source.minZoom`, and a vector tile layer's `minZoom` and `maxZoom`. Both
 * are normalized levels, so they compare with the map's zoom as they stand.
 * A raster tile source's `maxZoom` is not one: it is the deepest tile level
 * the service has, and the engine scales beyond it.
 */
function zoomWindow(definition: LayerDefinition): {
  readonly minZoom?: number;
  readonly maxZoom?: number;
} {
  if (isQueryLayer(definition)) {
    return { minZoom: definition.source.minZoom };
  }
  if (isVectorTileLayer(definition)) {
    return { minZoom: definition.minZoom, maxZoom: definition.maxZoom };
  }
  return {};
}

/**
 * Which way to zoom for a layer to show at a normalized `zoom`, or null when
 * the zoom is inside its window or it has none. Built from the definition
 * alone, so it names no layer.
 *
 * @internal
 */
export function layerZoomLimit(
  definition: LayerDefinition,
  zoom: number,
): ZoomLimit | null {
  const { minZoom, maxZoom } = zoomWindow(definition);
  if (minZoom !== undefined && zoom < minZoom) {
    return { kind: "zoom-in", level: minZoom };
  }
  if (maxZoom !== undefined && zoom >= maxZoom) {
    return { kind: "zoom-out", level: maxZoom };
  }
  return null;
}
