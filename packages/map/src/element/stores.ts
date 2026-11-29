// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * Something a page can read and listen to, in the shape of `LayerCatalogue`:
 * `getState` returns the same object until the state changes, and `subscribe`
 * calls the listener after each change, never from inside `subscribe`, and
 * returns the function that stops it. No method uses `this`, so both can be
 * passed on as they are, to React's `useSyncExternalStore` for one. In
 * releases after `0.2.0`, not in `0.2.0` or any earlier release.
 */
export interface MapStore<State> {
  /** The state now. */
  getState(): State;
  /** Calls `listener` after each change. Returns the function that stops it. */
  subscribe(listener: () => void): () => void;
}

/**
 * What a layer is doing, as a short name: `off`, `on`, `loading`, `ready`,
 * `empty`, `error`, one of the tile layer's `tiles-` states, or a zoom limit.
 * More may be added, so a reader needs a default for a name it does not know.
 * In releases after `0.2.0`, not in `0.2.0` or any earlier release.
 */
export type MapLayerStatus =
  | "off"
  | "on"
  | "tiles-slow"
  | "tiles-unavailable"
  | "tiles-format"
  | "loading"
  | "ready"
  | "empty"
  | "error"
  | "zoom-in"
  | "zoom-out";

/** One layer of a map, as a page reads it. In releases after `0.2.0`, not in `0.2.0` or any earlier release. */
export interface MapLayerState {
  /** The layer's id, as its definition gives it. */
  readonly id: string;
  /** Whether the layer is turned on. */
  readonly enabled: boolean;
  /** What the layer is doing. */
  readonly status: MapLayerStatus;
}

/**
 * The layers of a map and whether the list is there. In releases after
 * `0.2.0`, not in `0.2.0` or any earlier release.
 */
export interface MapLayersState {
  /**
   * `loading` while the map has not drawn its interface or the catalogue is
   * still loading, `failed` when the catalogue could not be loaded, and `ready`
   * once the list is known, empty or not.
   */
  readonly catalogue: "loading" | "ready" | "failed";
  /** Every layer the map offers, in catalogue order. Empty unless `ready`. */
  readonly layers: readonly MapLayerState[];
}

/** The state of a map that has not drawn its interface, or has been removed. */
export const NO_LAYERS: MapLayersState = Object.freeze({
  catalogue: "loading",
  layers: Object.freeze([]),
});

/** Whether two states hold the same layers, so a listener is told only of a change. */
export function sameLayers(a: MapLayersState, b: MapLayersState): boolean {
  return (
    a.catalogue === b.catalogue &&
    a.layers.length === b.layers.length &&
    a.layers.every((layer, index) => {
      const other = b.layers[index];
      return (
        other !== undefined &&
        layer.id === other.id &&
        layer.enabled === other.enabled &&
        layer.status === other.status
      );
    })
  );
}

/** A store of a state that is set from outside, and listeners that are told of each change. */
export interface ValueStore<State> extends MapStore<State> {
  /** Replaces the state, and tells the listeners when it differs from the one held. */
  set(next: State): void;
}

/** Makes a {@link ValueStore} that starts on `initial`. */
export function createValueStore<State>(
  initial: State,
  same: (a: State, b: State) => boolean,
): ValueStore<State> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    subscribe: (listener) => {
      const entry = () => listener();
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
      };
    },
    set: (next) => {
      if (same(state, next)) {
        return;
      }
      state = next;
      for (const listener of [...listeners]) {
        listener();
      }
    },
  };
}
