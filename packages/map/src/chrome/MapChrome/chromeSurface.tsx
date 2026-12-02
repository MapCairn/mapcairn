// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { SheetDetent } from "@mapcairn/core";
import { createContext, useContext } from "react";

/**
 * Facts that pass between `MapChrome` and the chrome components it lays out,
 * beyond the public `ChromeLayoutValue`. Internal to the chrome directory.
 *
 * @remarks `computeBottomSlotLayout` needs the sheet's detent (to hide the
 *   bottom slots at full) and, in the panel layout, the panel's right edge
 *   (to move bottom-start clear of it). The `Sheet` publishes both here,
 *   next to the top edge it publishes through `useChromeLayout()`. Going the
 *   other way, `MapChrome` says how tall the end stack may be and whether the
 *   tour card's slot is hidden. The parts take those as properties: the glue
 *   in `element/ChromeParts.tsx` reads them with `useEndStackHeight` and
 *   `useTourHidden` and passes them on.
 */
export interface ChromeSurfaceValue {
  /** The sheet publishes its detent while open in the sheet layout, else null. */
  publishSheetDetent(detent: SheetDetent | null): void;
  /**
   * The side panel publishes its right edge (px from the container's left)
   * while open in the panel layout, else null.
   */
  publishPanelEdge(px: number | null): void;
  /** The tallest the end stack may be, or null before the first measurement. */
  readonly endStackMaxHeight: number | null;
  /**
   * The height the zoom group is judged by: what the stack could have if the
   * bottom-centre slot held no status message (`data-status-message`), so a
   * message that comes and goes never takes the group away or brings it back.
   * Null before the first measurement. Without it the stack's own height counts.
   */
  readonly endStackZoomHeight?: number | null;
  /**
   * True while the tour card's slot is inert and hidden (the sheet is modal
   * or the bottom row has come up to the card), so the card does not ask for
   * focus it cannot take and gives focus up when it hides.
   */
  readonly tourHidden: boolean;
}

const defaultValue: ChromeSurfaceValue = {
  publishSheetDetent() {},
  publishPanelEdge() {},
  endStackMaxHeight: null,
  tourHidden: false,
};

/** Provided by `MapChrome` only. */
export const ChromeSurfaceContext =
  createContext<ChromeSurfaceValue>(defaultValue);

/**
 * Reads the internal chrome surface value. Outside a `MapChrome` it returns
 * no-op publishers and an unmeasured end stack, so components test alone.
 */
export function useChromeSurface(): ChromeSurfaceValue {
  return useContext(ChromeSurfaceContext);
}

/**
 * The height the end stack may judge its zoom group by: the height without
 * status messages where the chrome gives one, else the stack's own, and no
 * limit before the first measurement.
 */
export function useEndStackHeight(): number {
  const { endStackMaxHeight, endStackZoomHeight } = useChromeSurface();
  return endStackZoomHeight ?? endStackMaxHeight ?? Number.POSITIVE_INFINITY;
}

/** Whether the tour card's slot is hidden now. */
export function useTourHidden(): boolean {
  return useChromeSurface().tourHidden;
}
