// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LatLng, PixelPoint, ReadingDirection } from "@mapcairn/core";
import { useCallback } from "react";
import type { ChromeGeometry } from "../../chrome/layoutContext";
import type { MapContextValue } from "../../host";
import { freeCentre } from "../../layers/reveal";
import { freeCentrePixel, freeCentrePosition } from "./freeCentreTarget";

/** The part of the map's state {@link useFreeCentre} reads. */
export type FreeCentreMap = Pick<MapContextValue, "adapter" | "view">;

/** What {@link useFreeCentre} returns. */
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
 * The target of "at the map centre" for a tool whose panel covers part of the
 * map: the middle of what is left uncovered, so it is never under the sheet.
 * The chrome's `geometry` says what the sheet or side panel covers, and `map`
 * is the map's engine and view, and `direction` the page's reading direction,
 * which says which side the panel is on; all three are given rather than read
 * from context.
 */
export function useFreeCentre(
  { layout, viewport, panelEdge }: ChromeGeometry,
  { adapter, view }: FreeCentreMap,
  direction: ReadingDirection,
): FreeCentre {
  const covered = freeCentre({
    layout,
    viewport,
    panelEdge,
    direction,
  });
  const pixel = freeCentrePixel(adapter, covered, view.center);
  const position = useCallback(
    () => freeCentrePosition(adapter, pixel),
    [adapter, pixel],
  );
  return { pixel, position };
}
