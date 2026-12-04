// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ReadingDirection } from "@mapcairn/core";
import { type ChromeState, chromeGeometryOf } from "../../chrome/MapChrome";
import type { RevealGeometry } from "../../layers/reveal";

/** What the chrome measured for the parts that keep a feature clear of the sheet, and how far up the map key reaches. */
export interface SheetGeometry {
  /** Where the chrome covers the map, and the page's reading direction. */
  readonly geometry: RevealGeometry;
  /** How far up from the bottom edge the map key reaches while it shows, or null. */
  readonly mapKeyClearance: number | null;
}

/**
 * What the sheet's Layers and Shapes parts take from the chrome: where it
 * covers the map, on which side the side panel is (`direction`), and how far up
 * the map key reaches.
 */
export function sheetGeometryOf(
  state: ChromeState,
  direction: ReadingDirection,
): SheetGeometry {
  return {
    geometry: { ...chromeGeometryOf(state), direction },
    mapKeyClearance: state.mapKeyClearance,
  };
}
