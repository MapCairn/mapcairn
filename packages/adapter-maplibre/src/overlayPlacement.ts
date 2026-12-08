// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type LatLng,
  type MapPlacement,
  type MapProjection,
  mapMetresPerPixel,
  type ViewState,
} from "@mapcairn/core";
import type { Map as MapLibreMap } from "maplibre-gl";
import { pixelOf } from "./camera";
import { type HorizonCamera, isBeyondHorizon } from "./globeHorizon";

/** What {@link OverlayPlacement} needs from the adapter that owns the maps. */
export interface OverlayPlacementHost {
  /** The map on screen, or undefined before `mount` and after `destroy`. */
  map(): MapLibreMap | undefined;
  /** The view of `map`, or the view the adapter mounted with when there is none. */
  viewOf(map: MapLibreMap | undefined): ViewState;
}

/**
 * The shape the ui chose (flat or globe) and what depends on it: whether a
 * place is hidden by the horizon, how the ui places its overlay marks, and the
 * scale at a latitude.
 */
export class OverlayPlacement {
  /** The shape the ui chose. It wins over any projection a style asks for. */
  private shape: MapProjection = "flat";

  constructor(private readonly host: OverlayPlacementHost) {}

  get projection(): MapProjection {
    return this.shape;
  }

  choose(projection: MapProjection): void {
    this.shape = projection;
  }

  /** Sets the chosen shape on `map`; a style that has not loaded gets it from its `style.load`. */
  apply(map: MapLibreMap | undefined): void {
    map?.setProjection({ type: this.shape === "globe" ? "globe" : "mercator" });
  }

  /**
   * The engine's own horizon test (see {@link isBeyondHorizon}), which hides a place when the planet lies
   * between the camera and it, on any map the adapter made. A flat map hides
   * nothing.
   */
  isVisible(map: MapLibreMap | undefined, latlng: LatLng): boolean {
    if (!map || this.shape === "flat") {
      return true;
    }
    return !isBeyondHorizon(map._camera as unknown as HorizonCamera, latlng);
  }

  /**
   * How the ui places its overlay marks on `map` (the map on screen unless an
   * export asks for its render map), so presses and the exported image agree
   * with what it draws.
   */
  of(map = this.host.map()): MapPlacement {
    return {
      projection: this.shape,
      view: this.host.viewOf(map),
      project: (position) => pixelOf(map, position),
      isVisible: (position) => this.isVisible(map, position),
    };
  }

  /** Metres a pixel spans at `lat` (the view's centre latitude when omitted), for `view`. */
  metresPerPixel(view: ViewState, lat?: number): number {
    return mapMetresPerPixel(
      this.shape,
      lat ?? view.center.lat,
      view.center.lat,
      view.zoom,
    );
  }
}
