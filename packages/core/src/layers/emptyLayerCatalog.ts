// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LayerCatalog } from "../ports/layers";
import { createFixedCatalog, readyState } from "./catalogState";

/**
 * The {@link LayerCatalog} for a host that supplies no data layers, so the
 * sheet's Layers section stays hidden. Ready with no layers, frozen and
 * never changing, so one instance can be shared safely; a host with layers
 * supplies its own catalog.
 */
export const emptyLayerCatalog: LayerCatalog = createFixedCatalog(
  readyState(Object.freeze([])),
);
