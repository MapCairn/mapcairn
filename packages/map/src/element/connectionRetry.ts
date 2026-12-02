// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

import type { LayerDefinition } from "@mapcairn/core";
import type { LayerStatus } from "../layers/layerStatus";

/** The part of a data layer's state that decides whether it waits for a network. */
export interface RetryableLayer {
  readonly definition: Pick<LayerDefinition, "id">;
  readonly status: LayerStatus;
}

/** What {@link connectionRetry} reads and calls. */
export interface ConnectionRetryInputs {
  /** The map reports a tile that could not load. */
  readonly tileError: boolean;
  readonly layers: readonly RetryableLayer[];
  /** Asks the basemap's tiles again. */
  readonly retryTiles: () => void;
  /** Asks one layer to load again. */
  readonly retryLayer: (id: string) => void;
  /** Closes the connection notice once everything has been asked. */
  readonly done: () => void;
}

/**
 * What "Try again" does on the notice that the device is back: it asks for
 * everything that failed meanwhile, the basemap's tiles and the layers that
 * could not load for want of a network. It is undefined when nothing failed,
 * so the notice offers no button.
 */
export function connectionRetry({
  tileError,
  layers,
  retryTiles,
  retryLayer,
  done,
}: ConnectionRetryInputs): (() => void) | undefined {
  const failedLayers = layers.filter(
    ({ status }) => status.kind === "error" && status.error === "network",
  );
  if (!tileError && failedLayers.length === 0) {
    return undefined;
  }
  return () => {
    retryTiles();
    for (const { definition } of failedLayers) {
      retryLayer(definition.id);
    }
    done();
  };
}
