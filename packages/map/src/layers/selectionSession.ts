// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  type FeatureRef,
  type FeatureSelection,
  type FormatterRegistry,
  featureRefKey,
  type MessageCatalogue,
} from "@mapcairn/core";
import { createSessionStore } from "../session/sessionPlumbing";
import type { Announce } from "../ui/LiveRegion";
import { featureTitle } from "./featureTitle";
import {
  addedAnnouncement,
  clearedAnnouncement,
  removedAnnouncement,
  type SelectionAnnouncement,
  type TitleOf,
} from "./selectionMessages";
import {
  reconcileSnapshots,
  refsOfRemovedLayers,
  resolveSelection,
  type SelectedEntry,
  type SelectionSnapshots,
  selectableRefs,
} from "./selectionResolve";
import type { DataLayerState } from "./useDataLayers";

const NO_SNAPSHOTS: SelectionSnapshots = new Map();
const NO_ENTRIES: readonly SelectedEntry[] = [];
const NO_LAYERS: readonly DataLayerState[] = [];

/** The formatters card templates may name, when the host gives none of its own. */
export const DEFAULT_FORMATTERS = createFormatterRegistry();

/** A change that does nothing: the methods of {@link NO_SELECTION_STORE}. */
const DO_NOTHING = () => undefined;
const NO_REFS: readonly FeatureRef[] = Object.freeze([]);

/**
 * Stands in while the host supplies no store, so a session is made either way.
 * It holds nothing and refuses every addition (its limit is zero).
 */
export const NO_SELECTION_STORE: FeatureSelection = {
  limit: 0,
  getState: () => NO_REFS,
  subscribe: () => DO_NOTHING,
  add: DO_NOTHING,
  remove: DO_NOTHING,
  replace: DO_NOTHING,
  clear: DO_NOTHING,
};

/** What a selection holds apart from the layers: the references, select mode and the kept features. */
export interface SelectionSnapshot {
  /** The references in the host's store, in selection order. */
  readonly refs: readonly FeatureRef[];
  /** Whether select mode is on. It is only a flag: nothing here reads it. */
  readonly selecting: boolean;
  /** The features kept while their layers listed them, for a reference whose layer no longer does. */
  readonly snapshots: SelectionSnapshots;
}

/** What a {@link SelectionSession} reads when it needs it, so a caller can change them. */
export interface SelectionSessionInputs {
  /** The host's store. */
  readonly store: FeatureSelection;
  /** Says a change through the app-wide announcer. */
  readonly announce: () => Announce;
  /** The catalogue that words a feature's title. */
  readonly messages: () => MessageCatalogue;
  /** The formatters card templates may name, for the titles in messages. */
  readonly formatters: () => FormatterRegistry;
  /** The clock the layers use, for the titles. */
  readonly now: () => number;
}

/** The layers a {@link SelectionSession} resolves its references against. */
export interface SelectionLayers {
  /** The state of every layer in the catalogue. */
  readonly layerStates: readonly DataLayerState[];
  /** Whether the catalogue holds a ready list. */
  readonly catalogueReady: boolean;
}

/** The selected set as plain state: its state, its actions and what each change announces. */
export interface SelectionSession {
  /** The current snapshot; the same object until the references, the mode or the kept features change. */
  readonly getSnapshot: () => SelectionSnapshot;
  /** Calls `listener` after each change to the snapshot. Returns how to stop. */
  readonly subscribe: (listener: () => void) => () => void;
  /** Whether the host gave a store. Without one the map offers no selection. */
  readonly hasStore: boolean;
  /** The most references the store holds. */
  readonly limit: number;
  /**
   * Follows the host's store, taking its references again first in case they
   * changed since the session was made. Returns how to stop following. One
   * reader connects it: connecting again before it stopped follows twice.
   */
  readonly connect: () => () => void;
  /**
   * Gives the session the layers as they are now: the kept features are
   * brought up to date, and the references of a layer that a ready catalogue
   * no longer lists are dropped, once and in one message.
   */
  readonly setLayers: (layers: SelectionLayers) => void;
  /**
   * The references resolved against `layerStates`. Every entry that did not
   * change is kept, so a map move, which makes new layer states with the same
   * features, returns the entries it returned before.
   */
  readonly entriesFor: (
    layerStates: readonly DataLayerState[],
  ) => readonly SelectedEntry[];
  /** Turns select mode on or off. */
  readonly setSelecting: (selecting: boolean) => void;
  /** Selects the feature, or deselects it when it is selected. */
  readonly toggle: (ref: FeatureRef) => void;
  /** Selects the references that are not yet selected and belong to a feed layer. */
  readonly add: (refs: readonly FeatureRef[]) => void;
  /** Deselects the references that are selected. */
  readonly remove: (refs: readonly FeatureRef[]) => void;
  /** Empties the selection. */
  readonly clear: () => void;
}

/**
 * The selected set: the host's store resolved against the layers, with the
 * select-mode flag and one message through the announcer for each change a
 * person makes. A change made outside (hydration, a failed save) updates the
 * snapshot and is not announced. The store gives no result, so a refused
 * batch is told from one of duplicates by comparing the set before and after.
 * Nothing here reads React or the DOM.
 */
export function createSelectionSession(
  inputs: SelectionSessionInputs,
): SelectionSession {
  const { store: host } = inputs;
  const store = createSessionStore<SelectionSnapshot>({
    refs: host.getState(),
    selecting: false,
    snapshots: NO_SNAPSHOTS,
  });
  let layerStates = NO_LAYERS;
  /**
   * The ids of the list the catalogue last held while it was ready: none
   * until its first ready list. Loading and failed states leave it as it was,
   * so a later list is compared with the last one that was ready.
   */
  let listedLayerIds: ReadonlySet<string> | null = null;
  let kept = NO_ENTRIES;
  let keptFor: {
    readonly snapshot: SelectionSnapshot;
    readonly layerStates: readonly DataLayerState[];
  } | null = null;

  function show(patch: Partial<SelectionSnapshot>): void {
    store.show({ ...store.getSnapshot(), ...patch });
  }

  function reconcile(refs: readonly FeatureRef[]): SelectionSnapshots {
    return reconcileSnapshots(store.getSnapshot().snapshots, refs, layerStates);
  }

  function follow(): void {
    const refs = host.getState();
    if (refs === store.getSnapshot().refs) {
      return;
    }
    show({ refs, snapshots: reconcile(refs) });
  }

  const titleOf: TitleOf = (ref) => {
    const [entry] = resolveSelection(
      [ref],
      layerStates,
      store.getSnapshot().snapshots,
    );
    return entry?.status === "shown"
      ? featureTitle(entry.definition, entry.feature, inputs.formatters(), {
          now: inputs.now(),
          catalogue: inputs.messages(),
        })
      : null;
  };

  function change(
    mutate: (selection: FeatureSelection) => void,
    describe: (
      before: readonly FeatureRef[],
      after: readonly FeatureRef[],
      selection: FeatureSelection,
    ) => SelectionAnnouncement | null,
  ): void {
    const before = host.getState();
    mutate(host);
    const said = describe(before, host.getState(), host);
    if (said) {
      inputs.announce()(said.message, said.options);
    }
  }

  function add(requested: readonly FeatureRef[]): void {
    const wanted = selectableRefs(requested, layerStates);
    change(
      (selection) => selection.add(wanted),
      (before, after, selection) =>
        addedAnnouncement(wanted, before, after, selection.limit, titleOf),
    );
  }

  function remove(removed: readonly FeatureRef[]): void {
    change(
      (selection) => selection.remove(removed),
      (before, after) => removedAnnouncement(before, after, titleOf),
    );
  }

  function dropRemovedLayers(): void {
    const before = listedLayerIds;
    const now = new Set(layerStates.map((layer) => layer.definition.id));
    listedLayerIds = now;
    if (!before) {
      return;
    }
    const removed = refsOfRemovedLayers(host.getState(), before, now);
    if (removed.length > 0) {
      remove(removed);
    }
  }

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    hasStore: host !== NO_SELECTION_STORE,
    limit: host.limit,
    connect() {
      follow();
      return host.subscribe(follow);
    },
    setLayers(layers) {
      layerStates = layers.layerStates;
      const snapshots = reconcile(store.getSnapshot().refs);
      if (snapshots !== store.getSnapshot().snapshots) {
        show({ snapshots });
      }
      if (layers.catalogueReady) {
        dropRemovedLayers();
      }
    },
    entriesFor(states) {
      const snapshot = store.getSnapshot();
      if (keptFor?.snapshot === snapshot && keptFor.layerStates === states) {
        return kept;
      }
      kept = resolveSelection(snapshot.refs, states, snapshot.snapshots, kept);
      keptFor = { snapshot, layerStates: states };
      return kept;
    },
    setSelecting(selecting) {
      if (selecting !== store.getSnapshot().selecting) {
        show({ selecting });
      }
    },
    toggle(ref) {
      const key = featureRefKey(ref);
      const selected = host
        .getState()
        .some((held) => featureRefKey(held) === key);
      (selected ? remove : add)([ref]);
    },
    add,
    remove,
    clear() {
      change(
        (selection) => selection.clear(),
        (before) => clearedAnnouncement(before),
      );
    },
  };
}
