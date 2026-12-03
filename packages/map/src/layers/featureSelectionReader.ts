// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { memoLast } from "../lit/memoLast";
import type { SelectionSession } from "./selectionSession";
import type { DataLayers } from "./useDataLayers";
import type { FeatureSelectionState } from "./useFeatureSelection";

/** The selected set as the interface reads it, for any reader. */
export interface FeatureSelectionReader {
  /**
   * Gives the session the layers as they are now. It does nothing when the
   * layer states and the catalogue's readiness are the ones it was last given,
   * so a reader may call it after every change.
   */
  follow(layers: DataLayers): void;
  /**
   * The selected set resolved against `layers`, with every action on it, or
   * null when the host gave no store. The same object until the entries or
   * the select mode change.
   */
  read(layers: DataLayers): FeatureSelectionState | null;
}

/**
 * Reads a selection session as {@link FeatureSelectionState}, with no
 * framework. It never connects the session (`SelectionSession.connect`).
 *
 * @param session The session the map's mount made.
 */
export function createFeatureSelectionReader(
  session: SelectionSession,
): FeatureSelectionReader {
  let given: {
    readonly layerStates: DataLayers["layers"];
    readonly catalogueReady: boolean;
  } | null = null;
  const stateMemo = memoLast<FeatureSelectionState | null>();

  return {
    follow({ layers, catalogue }) {
      const catalogueReady = catalogue.status === "ready";
      if (
        given?.layerStates === layers &&
        given.catalogueReady === catalogueReady
      ) {
        return;
      }
      given = { layerStates: layers, catalogueReady };
      session.setLayers(given);
    },
    read({ layers }) {
      const { selecting } = session.getSnapshot();
      const entries = session.entriesFor(layers);
      return stateMemo([entries, selecting], () =>
        session.hasStore
          ? {
              entries,
              limit: session.limit,
              selecting,
              setSelecting: session.setSelecting,
              toggle: session.toggle,
              add: session.add,
              remove: session.remove,
              clear: session.clear,
            }
          : null,
      );
    },
  };
}
