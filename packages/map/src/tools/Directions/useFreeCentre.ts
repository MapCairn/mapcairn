// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LatLng, PixelPoint } from "@mapcairn/core";
import { useCallback } from "react";
import type { ChromeGeometry } from "../../chrome/layoutContext";
import { useReadingDirection } from "../../hooks/useReadingDirection";
import { useMap } from "../../host";
import { freeCentre } from "../../layers/reveal";
import { freeCentrePixel, freeCentrePosition } from "./freeCentreTarget";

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
 * Read it inside the map context; the chrome's `geometry` says what the sheet
 * or side panel covers.
 */
export function useFreeCentre({
  layout,
  viewport,
  panelEdge,
}: ChromeGeometry): FreeCentre {
  const { adapter, view } = useMap();
  const direction = useReadingDirection();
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
