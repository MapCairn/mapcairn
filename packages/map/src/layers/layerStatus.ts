// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  LayerError,
  type LayerErrorKind,
  type ZoomLimit,
} from "@mapcairn/core";

/** A failure a layer shows as an error: every kind but `aborted` and `empty`. */
export type LayerFailure = Exclude<LayerErrorKind, "aborted" | "empty">;

/**
 * Where a layer is: off, on (tiles), loading, loaded, empty, failed, or
 * outside its zoom window. Outside it, the status says the normalized level
 * to zoom to: `zoom-in` for a query layer too far out to ask for features or
 * a vector tile layer too far out to show, `zoom-out` for a vector tile layer
 * too far in. A raster tile layer is `on` until the map reports that it is still
 * waiting for its first tile (`tiles-slow`) or that none of its tiles loaded
 * (`tiles-unavailable`, which replaces `tiles-slow`). Either lasts until its
 * tiles change, it is turned off, or the map reports that a tile loaded
 * later, when it is `on` again. A vector tile layer has the same
 * two, and is also `tiles-wrong-format` when the map reports that its tiles could
 * not be read in the encoding its source declares, which lasts until its
 * tiles change or it is turned off.
 */
export type LayerStatus =
  | { readonly kind: "off" }
  | { readonly kind: "on" }
  | { readonly kind: "tiles-slow" }
  | { readonly kind: "tiles-unavailable" }
  | { readonly kind: "tiles-wrong-format" }
  | { readonly kind: "loading" }
  | {
      readonly kind: "ready";
      /** How many are drawn. */
      readonly count: number;
      readonly updatedAt: number;
      /** True when the query had more than its cap, so only the first are drawn. */
      readonly capped?: boolean;
    }
  | ZoomLimit
  | { readonly kind: "empty"; readonly updatedAt: number }
  | {
      readonly kind: "error";
      readonly error: LayerFailure;
      /**
       * Set when the device said it was offline as the request failed, so
       * the layer can word it as that while it still is. Absent otherwise.
       */
      readonly offline?: true;
    };

/**
 * The kind of a failed load or detail request, with anything that is not a
 * `LayerError` counted as `network`, as a failed `fetch` throws a
 * `TypeError`. `aborted` and `empty` are not failures the layer shows as an
 * error.
 */
export function errorKind(error: unknown): LayerErrorKind {
  return error instanceof LayerError ? error.kind : "network";
}
