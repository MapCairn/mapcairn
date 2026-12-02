// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useChromeLayout } from "../../chrome/layoutContext";
import { useReadingDirection } from "../../hooks/useReadingDirection";
import type { RevealGeometry } from "../../layers/reveal";

/** What the chrome measured for the parts that keep a feature clear of the sheet, and how far up the map key reaches. */
export interface SheetGeometry {
  /** Where the chrome covers the map, and the page's reading direction. */
  readonly geometry: RevealGeometry;
  /** How far up from the bottom edge the map key reaches while it shows, or null. */
  readonly mapKeyClearance: number | null | undefined;
}

/**
 * What the chrome measured, which it provides through context and the sheet's
 * parts cannot be told by the mount: read once inside the chrome and handed to
 * the parts as values. Outside the chrome it is the layout of a bare sheet.
 */
export function useSheetGeometry(): SheetGeometry {
  const { layout, viewport, panelEdge, mapKeyClearance } = useChromeLayout();
  const direction = useReadingDirection();
  return {
    geometry: { layout, viewport, panelEdge, direction },
    mapKeyClearance,
  };
}
