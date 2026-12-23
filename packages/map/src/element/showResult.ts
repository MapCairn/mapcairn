// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapAdapter, SearchResult } from "@mapcairn/core";

/** The zoom a result with no extent is shown at. */
const RESULT_ZOOM = 14;
/** The closest zoom a result with an extent is fitted to. */
const RESULT_MAX_ZOOM = 16;

/** Moves the map to a search result: its extent when it has one, otherwise its center. */
export function showResult(
  adapter: Pick<MapAdapter, "setView" | "fitBounds">,
  result: Pick<SearchResult, "center" | "bounds">,
): void {
  if (result.bounds) {
    adapter.fitBounds(result.bounds, { maxZoom: RESULT_MAX_ZOOM });
    return;
  }
  adapter.setView({ center: result.center, zoom: RESULT_ZOOM });
}
