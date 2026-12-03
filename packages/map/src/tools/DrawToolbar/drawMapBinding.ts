// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapAdapter, MapEditHandle, MapHandleDrag } from "@mapcairn/core";

/** The part of the map adapter the draw tool talks to. */
export type DrawBindingAdapter = Pick<MapAdapter, "on" | "setEditHandles">;

/** What {@link bindDrawToAdapter} connects the adapter to. */
export interface DrawBindingInputs {
  /** The handles to give the adapter to start with. */
  readonly handles: readonly MapEditHandle[];
  /** Receives each step of a press on an edit handle. */
  readonly onHandleDrag: (drag: MapHandleDrag) => void;
  /** Receives the handle a mouse is over, or null when it leaves. */
  readonly onHandleHover: (id: string | null) => void;
}

/** A live connection between the draw tool and one adapter. */
export interface DrawMapBinding {
  /** Gives the adapter new handles. Does nothing once disposed, or for the same array it already has. */
  readonly setHandles: (handles: readonly MapEditHandle[]) => void;
  /** Stops listening and takes the handles away, so a press on the bare map never starts a drag that nothing draws. Safe to call twice. */
  readonly dispose: () => void;
}

/**
 * Connects the draw tool to a live map without drawing anything: it gives the
 * adapter the handles of the selected shape, and passes the adapter's handle
 * presses and hovers to the tool. It has no React or DOM, so the map's
 * bindings (`createMapBindings`) and a Lit part can share it.
 */
export function bindDrawToAdapter(
  adapter: DrawBindingAdapter,
  { handles, onHandleDrag, onHandleHover }: DrawBindingInputs,
): DrawMapBinding {
  let disposed = false;
  let current = handles;
  adapter.setEditHandles(current);
  const stops = [
    adapter.on("handleDrag", onHandleDrag),
    adapter.on("handleHover", onHandleHover),
  ];
  return {
    setHandles(next) {
      if (disposed || next === current) {
        return;
      }
      current = next;
      adapter.setEditHandles(next);
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      for (const stop of stops) {
        stop();
      }
      adapter.setEditHandles([]);
    },
  };
}
