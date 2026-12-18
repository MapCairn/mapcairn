// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapAdapter, MapAdapterFactory } from "@mapcairn/core";

/**
 * The adapter the map asks for its tile placeholders before its services
 * exist, kept for the first map that wants an adapter so no adapter is built
 * only to be asked.
 *
 * @internal
 */
export interface AskedAdapter {
  /** What the adapter fills in a tile URL, building the adapter on the first question. */
  urlPlaceholders(): readonly string[];
  /** The adapter built to answer, once, and `build()` for each one after it. */
  next(build: MapAdapterFactory): MapAdapter;
  /** Lets go of the adapter built to answer, when no map took it. */
  dispose(): void;
}

/** Builds an {@link AskedAdapter} that asks the adapter `factory` makes. */
export function createAskedAdapter(factory: MapAdapterFactory): AskedAdapter {
  let asked: MapAdapter | undefined;
  return {
    urlPlaceholders: () => {
      asked ??= factory();
      return asked.urlPlaceholders;
    },
    next: (build) => {
      const adapter = asked ?? build();
      asked = undefined;
      return adapter;
    },
    dispose: () => {
      asked?.destroy();
      asked = undefined;
    },
  };
}
