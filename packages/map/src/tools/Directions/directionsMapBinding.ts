// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type LayerGeometry,
  type MapAdapter,
  type MapFitOptions,
  type ResolvedTheme,
  routeBounds,
} from "@mapcairn/core";
import { parseColour, toHex, tokenValues } from "@mapcairn/theme";
import { FIT_MAX_ZOOM } from "../../layers/reveal";
import type { DirectionsOutcome } from "./directionsView";

/**
 * Map ids of what directions draws. Definition ids cannot contain a colon, so they never meet a layer's.
 *
 * @internal
 */
export const ROUTE_CASING_LAYER_ID = ":route-casing";
/**
 * Map id of the route line.
 *
 * @internal
 */
export const ROUTE_LAYER_ID = ":route";
/**
 * Map id of the travel-time area.
 *
 * @internal
 */
export const AREA_LAYER_ID = ":area";
/**
 * Map id of the casing round the travel-time area's edge.
 *
 * @internal
 */
export const AREA_CASING_LAYER_ID = ":area-casing";

/** Radius of a stop's disc on the map, in pixels. */
export const STOP_DISC_RADIUS_PX = 12;

/**
 * The room added to every side of the fit, a whole disc, so a stop at the end
 * of the route is drawn clear of the edge the fit leaves and not on it.
 */
const STOP_FIT_ROOM_PX = STOP_DISC_RADIUS_PX * 2;

/** Width of the route line, in pixels, and of the casing under it. */
const ROUTE_WIDTH_PX = 5;
const ROUTE_CASING_WIDTH_PX = 9;

/**
 * Width of the travel-time area's outline, in pixels, and of the casing round
 * it, which carries the outline over a basemap where the blue alone is too
 * close to the land.
 */
const AREA_OUTLINE_WIDTH_PX = 2;
const AREA_CASING_WIDTH_PX = 6;

/**
 * The rings of an area as lines, so a casing can be drawn round its edge
 * without a fill of its own.
 */
function edgeOf(geometry: LayerGeometry): LayerGeometry {
  if (geometry.type === "Polygon") {
    return { type: "MultiLineString", coordinates: geometry.coordinates };
  }
  if (geometry.type === "MultiPolygon") {
    return {
      type: "MultiLineString",
      coordinates: geometry.coordinates.flat(),
    };
  }
  return geometry;
}

/** The part of the map adapter the directions binding talks to. */
export type DirectionsBindingAdapter = Pick<
  MapAdapter,
  "setShapeLayer" | "removeLayer" | "fitBounds"
>;

/** A live connection between the directions result and one map adapter. */
export interface DirectionsBinding {
  /**
   * Draws the result in the theme's route colours and fits the map to it,
   * replacing what was drawn before. For the result it already shows, it
   * draws again only when the theme changed, and does not fit again. Does
   * nothing once stopped.
   */
  readonly show: (
    result: DirectionsOutcome | null,
    theme: ResolvedTheme,
  ) => void;
  /** Takes everything it drew off the map. Safe to call twice. */
  readonly stop: () => void;
}

/**
 * Connects directions to a live map without drawing anything of its own: it
 * draws a route as a line on a casing, or a travel-time area as an outlined,
 * tinted shape with a casing round its edge, through the adapter's shape
 * layers, and fits the map to it.
 * The colours are the theme's `mapRoute` and `mapRouteCasing`, as hex because
 * the engine draws them: the SDK's blue, which a host's accent does not change. The engine draws the shapes, so they stay sharp while the map moves
 * and come back after a basemap swap. It has no DOM, so the map
 * region's content and a Lit part can share it.
 *
 * @param padding - Read once for each new result, when the map is fitted, so a
 *   panel that moves afterwards does not move the map.
 */
export function createDirectionsBinding(
  adapter: DirectionsBindingAdapter,
  padding: () => NonNullable<MapFitOptions["padding"]>,
): DirectionsBinding {
  let shown: DirectionsOutcome | null = null;
  let shownTheme: ResolvedTheme | null = null;
  let stopped = false;

  function clear(): void {
    adapter.removeLayer(ROUTE_CASING_LAYER_ID);
    adapter.removeLayer(ROUTE_LAYER_ID);
    adapter.removeLayer(AREA_CASING_LAYER_ID);
    adapter.removeLayer(AREA_LAYER_ID);
  }

  function draw(result: DirectionsOutcome, theme: ResolvedTheme): void {
    const roles = tokenValues.themeValues[theme].colour;
    const colour = toHex(parseColour(roles.mapRoute));
    if (result.kind === "route") {
      // The port's positions are readonly pairs; the features hold plain arrays.
      const geometries = result.legs.map(
        (leg) => leg.geometry as unknown as LayerGeometry,
      );
      adapter.setShapeLayer(ROUTE_CASING_LAYER_ID, {
        geometries,
        colour: toHex(parseColour(roles.mapRouteCasing)),
        lineWidth: ROUTE_CASING_WIDTH_PX,
      });
      adapter.setShapeLayer(ROUTE_LAYER_ID, {
        geometries,
        colour,
        lineWidth: ROUTE_WIDTH_PX,
      });
      return;
    }
    const geometries = result.features.map(
      (feature) => feature.geometry as unknown as LayerGeometry,
    );
    adapter.setShapeLayer(AREA_CASING_LAYER_ID, {
      geometries: geometries.map(edgeOf),
      colour: toHex(parseColour(roles.mapRouteCasing)),
      lineWidth: AREA_CASING_WIDTH_PX,
    });
    adapter.setShapeLayer(AREA_LAYER_ID, {
      geometries,
      colour,
      lineWidth: AREA_OUTLINE_WIDTH_PX,
    });
  }

  function fitTo(result: DirectionsOutcome): void {
    const bounds = routeBounds(
      result.kind === "route" ? result.legs : result.features,
    );
    if (!bounds) {
      return;
    }
    const { top, right, bottom, left } = padding();
    adapter.fitBounds(bounds, {
      maxZoom: FIT_MAX_ZOOM,
      padding: {
        top: top + STOP_FIT_ROOM_PX,
        right: right + STOP_FIT_ROOM_PX,
        bottom: bottom + STOP_FIT_ROOM_PX,
        left: left + STOP_FIT_ROOM_PX,
      },
    });
  }

  return {
    show(result, theme) {
      if (stopped || (result === shown && theme === shownTheme)) {
        return;
      }
      const isNew = result !== shown;
      shown = result;
      shownTheme = theme;
      clear();
      if (!result) {
        return;
      }
      draw(result, theme);
      if (isNew) {
        fitTo(result);
      }
    },
    stop() {
      if (stopped) {
        return;
      }
      stopped = true;
      shown = null;
      clear();
    },
  };
}
