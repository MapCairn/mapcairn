// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LayerGeometry, MapAdapter, MapShapes } from "@mapcairn/core";
import { tokenValues } from "@mapcairn/theme";
import type { AdapterTap } from "./adapterTap";

/**
 * The start of the map id of every overlay. A layer's own id never holds a
 * colon, so an overlay never meets a layer, the affected area or another
 * overlay of a different name.
 */
export const OVERLAY_ID_PREFIX = ":overlay:";

/** The width of an overlay's lines and outlines, in CSS pixels. */
const OVERLAY_LINE_WIDTH = 3;

/**
 * An overlay's look is fixed, so a page cannot draw a colour outside the data
 * palette or one that clashes with the map: the palette's vermillion, a
 * translucent fill and a dashed outline. The dash is a second signal beside
 * the colour, so the overlay reads in greyscale and for people who cannot tell
 * the colours apart.
 */
const OVERLAY_LOOK: Omit<MapShapes, "geometries"> = {
  colour: tokenValues.dataPalette.vermillion,
  lineWidth: OVERLAY_LINE_WIDTH,
  dash: "dashed",
};

/** The page's temporary overlays on one map. */
export interface HostOverlays {
  /** Draws these shapes under `id`, in place of an overlay of that name. */
  set(id: string, geometries: readonly LayerGeometry[]): void;
  /** Removes the overlay `id`, and nothing else. An id that was not set is ignored. */
  clear(id: string): void;
  /** Forgets every overlay and stops drawing. The adapter's own layers go with the map. */
  release(): void;
}

/**
 * Keeps the overlays a page set and draws them through the adapter's shape
 * layers. It holds them itself, so one set before the engine was drawing is
 * drawn when the map mounts, and a replacement adapter (after a retry) gets
 * them all again; a basemap swap or a switch between flat and globe is the
 * adapter's, which keeps every shape layer through both. Overlays are nowhere
 * else: not in the layers' state, the link or the shapes a person draws.
 */
export function createHostOverlays(
  tap: Pick<AdapterTap, "mountedAdapter" | "onMounted">,
): HostOverlays {
  const held = new Map<string, readonly LayerGeometry[]>();
  let released = false;
  const draw = (
    adapter: MapAdapter,
    id: string,
    geometries: readonly LayerGeometry[],
  ) => {
    adapter.setShapeLayer(`${OVERLAY_ID_PREFIX}${id}`, {
      ...OVERLAY_LOOK,
      geometries,
    });
  };
  const stop = tap.onMounted((adapter) => {
    for (const [id, geometries] of held) {
      draw(adapter, id, geometries);
    }
  });
  return {
    set(id, geometries) {
      if (released) {
        return;
      }
      held.set(id, geometries);
      const adapter = tap.mountedAdapter();
      if (adapter) {
        draw(adapter, id, geometries);
      }
    },
    clear(id) {
      if (released || !held.delete(id)) {
        return;
      }
      tap.mountedAdapter()?.removeLayer(`${OVERLAY_ID_PREFIX}${id}`);
    },
    release() {
      released = true;
      held.clear();
      stop();
    },
  };
}
