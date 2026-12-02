// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { FeatureRef } from "@mapcairn/core";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useSelectionStore } from "../services";
import type { SelectedEntry } from "./selectionResolve";
import type { SelectionSession } from "./selectionSession";
import type { DataLayers } from "./useDataLayers";

/** What {@link useFeatureSelectionOf} returns: the selected set as the ui shows it, and every action on it. */
export interface FeatureSelectionState {
  /** The selected references in selection order, each resolved against the layers (see {@link SelectedEntry}). */
  readonly entries: readonly SelectedEntry[];
  /** The most references the store holds. */
  readonly limit: number;
  /** Whether select mode is on. It is only a flag: nothing here reads it. */
  readonly selecting: boolean;
  /** Turns select mode on or off. */
  setSelecting(selecting: boolean): void;
  /** Selects the feature, or deselects it when it is selected. */
  toggle(ref: FeatureRef): void;
  /**
   * Selects the references that are not yet selected and belong to a feed
   * layer. The store refuses the whole batch when it would pass its limit.
   */
  add(refs: readonly FeatureRef[]): void;
  /** Deselects the references that are selected. Always allowed. */
  remove(refs: readonly FeatureRef[]): void;
  /** Empties the selection. */
  clear(): void;
}

/**
 * The selected set as the ui shows it: the host's `FeatureSelection` store,
 * resolved against the layers, with the select-mode flag and one message to
 * the live region for each change a person makes, read from a session that
 * the map's mount made over the services (`createMountSessions`).
 *
 * Call it once, in the host beside `useDataLayersOf`, and hand the result down
 * with `SelectionProvider`: its state outlives the sheet's sections, which
 * unmount. It gives the session the layers as they change and connects it
 * while the component is mounted. It returns null when the host supplies no
 * store, so a host without one offers no selection.
 *
 * @remarks A reference shows its layer's loaded feature, else a snapshot kept
 *   while it was loaded, but only while its layer is on and is a feed layer.
 *   Otherwise it is not shown, and it stays in the store and counts. Turning a
 *   layer off drops nothing and says nothing here: the layers session announces
 *   the turning off itself, and its Undo brings the references back. A layer
 *   that a ready catalogue removes is different: it cannot come back by Undo,
 *   so its references are dropped, once and in one message, when the removal
 *   is seen. Nothing is dropped at mount, while the catalogue is loading or
 *   has failed, for a layer the catalogue never listed, or for a reference a
 *   store hydrates later. A change made outside (hydration, a failed save)
 *   updates `entries` and is not announced. Each message carries the new
 *   total, because the live region replaces a waiting message that is not
 *   kept with a later one when both arrive within `THROTTLE_MS` of the last
 *   one sent. The refusal of a batch past the limit is assertive, the rest
 *   polite.
 */
export function useFeatureSelectionOf(
  session: SelectionSession,
  layers: DataLayers,
): FeatureSelectionState | null {
  const hostStore = useSelectionStore();
  const { selecting } = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
  const layerStates = layers.layers;
  const catalogueReady = layers.catalogue.status === "ready";

  useEffect(
    () => session.setLayers({ layerStates, catalogueReady }),
    [session, layerStates, catalogueReady],
  );
  useEffect(() => session.connect(), [session]);

  const entries = session.entriesFor(layerStates);
  return useMemo(
    () =>
      hostStore
        ? {
            entries,
            limit: hostStore.limit,
            selecting,
            setSelecting: session.setSelecting,
            toggle: session.toggle,
            add: session.add,
            remove: session.remove,
            clear: session.clear,
          }
        : null,
    [hostStore, session, entries, selecting],
  );
}
