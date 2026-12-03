// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  LatLng,
  MapAdapter,
  PixelPoint,
  ReadingDirection,
} from "@mapcairn/core";
import type { ChromeGeometry } from "../../chrome/MapChrome";
import type { MapContextValue } from "../../host";
import { freeCentre } from "../../layers/reveal";
import { memoLast } from "../../lit/memoLast";

/**
 * The pixel "at the map centre" for a chrome that covers part of the map
 * (`geometry`): the middle of what it leaves free, or the middle of the whole
 * map before the chrome has measured, or null before the map has mounted.
 */
export function freeCentrePixelFor(
  { layout, viewport, panelEdge }: ChromeGeometry,
  adapter: MapAdapter | null,
  centre: LatLng,
  direction: ReadingDirection,
): PixelPoint | null {
  const covered = freeCentre({ layout, viewport, panelEdge, direction });
  return freeCentrePixel(adapter, covered, centre);
}

/**
 * The pixel "at the map centre" means: the middle of the part of the map the
 * panel leaves free (`covered`), or the middle of the whole map before the
 * chrome has measured, or null before the map has mounted.
 */
export function freeCentrePixel(
  adapter: MapAdapter | null,
  covered: PixelPoint | null,
  centre: LatLng,
): PixelPoint | null {
  return adapter ? (covered ?? adapter.project(centre)) : null;
}

/** The place under `pixel`, or null before the map has mounted or without a pixel. */
export function freeCentrePosition(
  adapter: MapAdapter | null,
  pixel: PixelPoint | null,
): LatLng | null {
  return adapter && pixel ? adapter.unproject(pixel) : null;
}

/** The part of the map context the free centre reads. */
export type FreeCentreMap = Pick<MapContextValue, "adapter" | "view">;

/** The middle of the part of the map the chrome leaves free. */
export interface FreeCentre {
  /**
   * The middle of the part of the map the sheet or side panel leaves free, in
   * pixels, or the middle of the whole map before the chrome has measured.
   * Null before the map has mounted.
   */
  readonly pixel: PixelPoint | null;
  /** The place under {@link FreeCentre.pixel}, read when asked, or null before the map has mounted. */
  readonly position: () => LatLng | null;
}

/** The free centre of the map, for any reader. */
export interface FreeCentreReader {
  /**
   * The free centre for what is true now. The same object, and so the same
   * `position`, while the adapter and the pixel are, so a reader can compare
   * it.
   */
  read(
    geometry: ChromeGeometry,
    map: FreeCentreMap,
    direction: ReadingDirection,
  ): FreeCentre;
}

/** Reads the free centre of the map ({@link freeCentrePixelFor}), with no framework. */
export function createFreeCentreReader(): FreeCentreReader {
  const memo = memoLast<FreeCentre>();
  return {
    read(geometry, { adapter, view }, direction) {
      const pixel = freeCentrePixelFor(
        geometry,
        adapter,
        view.center,
        direction,
      );
      return memo([adapter, pixel?.x, pixel?.y], () => ({
        pixel,
        position: () => freeCentrePosition(adapter, pixel),
      }));
    },
  };
}
