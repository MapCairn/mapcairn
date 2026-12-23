// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  LatLng,
  MapAdapter,
  PixelPoint,
  ReadingDirection,
} from "@mapcairn/core";
import type { ChromeGeometry } from "../../chrome/MapChrome";
import type { MapContextValue } from "../../host";
import { freeCenter } from "../../layers/reveal";
import { memoLast } from "../../lit/memoLast";

/**
 * The pixel "at the map center" for a chrome that covers part of the map
 * (`geometry`): the middle of what it leaves free, or the middle of the whole
 * map before the chrome has measured, or null before the map has mounted.
 */
export function freeCenterPixelFor(
  { layout, viewport, panelEdge }: ChromeGeometry,
  adapter: MapAdapter | null,
  center: LatLng,
  direction: ReadingDirection,
): PixelPoint | null {
  const covered = freeCenter({ layout, viewport, panelEdge, direction });
  return freeCenterPixel(adapter, covered, center);
}

/**
 * The pixel "at the map center" means: the middle of the part of the map the
 * panel leaves free (`covered`), or the middle of the whole map before the
 * chrome has measured, or null before the map has mounted.
 */
function freeCenterPixel(
  adapter: MapAdapter | null,
  covered: PixelPoint | null,
  center: LatLng,
): PixelPoint | null {
  return adapter ? (covered ?? adapter.project(center)) : null;
}

/** The place under `pixel`, or null before the map has mounted or without a pixel. */
function freeCenterPosition(
  adapter: MapAdapter | null,
  pixel: PixelPoint | null,
): LatLng | null {
  return adapter && pixel ? adapter.unproject(pixel) : null;
}

/** The part of the map context the free center reads. */
export type FreeCenterMap = Pick<MapContextValue, "adapter" | "view">;

/** The middle of the part of the map the chrome leaves free. */
export interface FreeCenter {
  /**
   * The middle of the part of the map the sheet or side panel leaves free, in
   * pixels, or the middle of the whole map before the chrome has measured.
   * Null before the map has mounted.
   */
  readonly pixel: PixelPoint | null;
  /** The place under {@link FreeCenter.pixel}, read when asked, or null before the map has mounted. */
  readonly position: () => LatLng | null;
}

/** The free center of the map, for any reader. */
export interface FreeCenterReader {
  /**
   * The free center for what is true now. The same object, and so the same
   * `position`, while the adapter and the pixel are, so a reader can compare
   * it.
   */
  read(
    geometry: ChromeGeometry,
    map: FreeCenterMap,
    direction: ReadingDirection,
  ): FreeCenter;
}

/** Reads the free center of the map ({@link freeCenterPixelFor}), with no framework. */
export function createFreeCenterReader(): FreeCenterReader {
  const memo = memoLast<FreeCenter>();
  return {
    read(geometry, { adapter, view }, direction) {
      const pixel = freeCenterPixelFor(
        geometry,
        adapter,
        view.center,
        direction,
      );
      return memo([adapter, pixel?.x, pixel?.y], () => ({
        pixel,
        position: () => freeCenterPosition(adapter, pixel),
      }));
    },
  };
}
