// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  type FeatureRef,
  type FeatureSelection,
  type FormatterRegistry,
} from "@mapcairn/core";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useLatestRef } from "../hooks/useLatestRef";
import { useMessages, useSelectionStore } from "../services";
import { useAnnounce } from "../ui/LiveRegion";
import type { SelectedEntry } from "./selectionResolve";
import { createSelectionSession } from "./selectionSession";
import type { DataLayers } from "./useDataLayers";

const DEFAULT_FORMATTERS = createFormatterRegistry();

/** A change that does nothing: the methods of {@link NO_STORE}. */
const DO_NOTHING = () => undefined;
const NO_REFS: readonly FeatureRef[] = Object.freeze([]);

/**
 * Stands in while the host supplies no store, so every hook below is called
 * either way. It holds nothing, refuses every addition (its limit is zero),
 * and the state built from it is never returned.
 */
const NO_STORE: FeatureSelection = {
  limit: 0,
  getState: () => NO_REFS,
  subscribe: () => DO_NOTHING,
  add: DO_NOTHING,
  remove: DO_NOTHING,
  replace: DO_NOTHING,
  clear: DO_NOTHING,
};

/** Options for {@link useFeatureSelection}. */
export interface UseFeatureSelectionOptions {
  /** The formatters card templates may name, for the titles in messages. Defaults to the built-ins. */
  readonly formatters?: FormatterRegistry;
}

/** What {@link useFeatureSelection} returns: the selected set as the ui shows it, and every action on it. */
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
 * the live region for each change a person makes. A `SelectionSession` holds
 * the state outside React and this hook reads it.
 *
 * Call it once, in the host beside `useDataLayers`, and hand the result down
 * with `SelectionProvider`: its state outlives the sheet's sections, which
 * unmount. It returns null when the host supplies no store, so a host without
 * one offers no selection.
 *
 * @remarks A reference shows its layer's loaded feature, else a snapshot kept
 *   while it was loaded, but only while its layer is on and is a feed layer.
 *   Otherwise it is not shown, and it stays in the store and counts. Turning a
 *   layer off drops nothing and says nothing here: `useDataLayers` announces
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
export function useFeatureSelection(
  layers: DataLayers,
  options: UseFeatureSelectionOptions = {},
): FeatureSelectionState | null {
  const { formatters = DEFAULT_FORMATTERS } = options;
  const hostStore = useSelectionStore();
  const store = hostStore ?? NO_STORE;
  const latest = useLatestRef({
    announce: useAnnounce(),
    messages: useMessages(),
    formatters,
    now: layers.now,
  });
  const session = useMemo(
    () =>
      createSelectionSession({
        store,
        announce: () => latest.current.announce,
        messages: () => latest.current.messages,
        formatters: () => latest.current.formatters,
        now: () => latest.current.now(),
      }),
    [store, latest],
  );
  const { selecting } = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
  const layerStates = layers.layers;
  const catalogueReady = layers.catalogue.status === "ready";

  useEffect(() => session.connect(), [session]);
  useEffect(
    () => session.setLayers({ layerStates, catalogueReady }),
    [session, layerStates, catalogueReady],
  );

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
