// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  type BasemapAvailabilityStore,
  createBasemapAvailabilityStore,
  UNAVAILABLE_FOR_MS,
} from "./basemapAvailabilityStore";

export { UNAVAILABLE_FOR_MS };

/** What {@link useBasemapAvailability} returns. */
export interface BasemapAvailability {
  /** The ids of the basemaps that are not working right now. Held in memory, never stored. */
  readonly unavailable: ReadonlySet<string>;
  /**
   * Marks a basemap unavailable. The mark lapses after
   * {@link UNAVAILABLE_FOR_MS}, so a provider that recovers returns without a
   * reload, and marking it again restarts that time.
   */
  readonly markUnavailable: (id: string) => void;
  /** Marks one basemap, or every basemap when no id is given, available again. */
  readonly clear: (id?: string) => void;
}

const BasemapAvailabilityContext = createContext<BasemapAvailability | null>(
  null,
);

/**
 * Keeps which basemaps are not working, for the picker (which disables their
 * tiles) and for the app (which marks a basemap whose tiles all failed).
 * {@link ServicesProvider} mounts it, so every component below can read it.
 * It reads a {@link BasemapAvailabilityStore}, the page's own when it gives
 * one (which the page then disposes) and else one it keeps while mounted.
 */
export function BasemapAvailabilityProvider({
  store: pageStore,
  children,
}: {
  /** The store the page made and keeps. Left out, the provider makes its own. */
  readonly store?: BasemapAvailabilityStore;
  readonly children: ReactNode;
}) {
  const [ownStore] = useState(createBasemapAvailabilityStore);
  const store = pageStore ?? ownStore;
  useEffect(
    () => () => {
      if (pageStore === undefined) {
        ownStore.dispose();
      }
    },
    [pageStore, ownStore],
  );
  const unavailable = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
  const value = useMemo(
    () => ({
      unavailable,
      markUnavailable: store.markUnavailable,
      clear: store.clear,
    }),
    [unavailable, store],
  );
  return (
    <BasemapAvailabilityContext.Provider value={value}>
      {children}
    </BasemapAvailabilityContext.Provider>
  );
}

/**
 * Which basemaps are not working right now, and how to mark one. Throws
 * outside a {@link ServicesProvider}, because a missing provider is a wiring bug.
 */
export function useBasemapAvailability(): BasemapAvailability {
  const value = useContext(BasemapAvailabilityContext);
  if (!value) {
    throw new Error(
      "useBasemapAvailability must be used inside a ServicesProvider.",
    );
  }
  return value;
}
