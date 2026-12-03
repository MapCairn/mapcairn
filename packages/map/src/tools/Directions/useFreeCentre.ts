// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LatLng, PixelPoint, ReadingDirection } from "@mapcairn/core";
import { useCallback } from "react";
import type { ChromeGeometry } from "../../chrome/MapChrome";
import type { MapContextValue } from "../../host";
import { freeCentrePixelFor, freeCentrePosition } from "./freeCentreTarget";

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

/**
 * The free centre of the map for a React reader: {@link freeCentrePixelFor}
 * with a `position` that is stable while the pixel is. Deletable once its
 * callers are not React.
 */
export function useFreeCentre(
  geometry: ChromeGeometry,
  { adapter, view }: FreeCentreMap,
  direction: ReadingDirection,
): FreeCentre {
  const pixel = freeCentrePixelFor(geometry, adapter, view.center, direction);
  const position = useCallback(
    () => freeCentrePosition(adapter, pixel),
    [adapter, pixel],
  );
  return { pixel, position };
}
