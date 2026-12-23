// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { CatalogRefresh, CatalogState } from "@mapcairn/core";

/** What the Layers section needs to know about the catalog besides its layers. */
export interface CatalogView {
  /** Whether the catalog is loading, ready or failed. */
  readonly status: CatalogState["status"];
  /** How many definitions the host supplied that were left out. Zero unless `ready`. */
  readonly skipped: number;
  /** Where a refresh of the list has got to. `idle` unless `ready`. */
  readonly refresh: CatalogRefresh;
  /** Whether the last attempt to load failed (see `loadFailed`), so Try again has something to do. */
  readonly failed: boolean;
  /**
   * True when the catalog was not ready at mount, so its list arrived or
   * will arrive later and an empty one is worth saying. False for a host whose
   * layers were there from the start.
   */
  readonly awaited: boolean;
}

/** The view of a catalog state. `awaited` is fixed at mount by the caller. */
export function catalogView(
  state: CatalogState,
  awaited: boolean,
): CatalogView {
  const failed = loadFailed(state);
  return state.status === "ready"
    ? {
        status: "ready",
        skipped: state.skipped.length,
        refresh: state.refresh,
        failed,
        awaited,
      }
    : { status: state.status, skipped: 0, refresh: "idle", failed, awaited };
}

/** Whether the last attempt to load the catalog failed, as a failed load or a failed refresh. */
export function loadFailed(state: CatalogState): boolean {
  return (
    state.status === "failed" ||
    (state.status === "ready" && state.refresh === "failed")
  );
}

/**
 * Whether the section is left out: the catalog is ready and has no layers,
 * and it was ready and empty from the start, so the host has none to offer.
 */
export function hidesSection(view: CatalogView, layerCount: number): boolean {
  return view.status === "ready" && layerCount === 0 && !view.awaited;
}
