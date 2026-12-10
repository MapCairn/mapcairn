// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LatLng, MapAdapter } from "@mapcairn/core";
import { isCursorReadout } from "./pointerTargets";

/** What a pointer position reads at the moment it needs it. */
export interface PointerPositionSource {
  /** The map region; positions are measured from its top-left corner. Null while there is none. */
  readonly host: HTMLElement | null;
  /** Returns the mounted adapter, or null while there is none. */
  readonly getAdapter: () => MapAdapter | null;
  /** Receives the position under a mouse or pen, or null when it leaves the map. */
  readonly onPointerMove?: (latlng: LatLng | null) => void;
}

/** The part of a pointer-move event a pointer position reads. */
export interface PointerMoveEvent {
  readonly pointerType: string;
  readonly clientX: number;
  readonly clientY: number;
}

/** The part of a pointer-leave event a pointer position reads. */
export interface PointerLeaveEvent {
  readonly pointerType: string;
  /** The browser's own other target: where the pointer went. */
  readonly relatedTarget: EventTarget | null;
}

/** The handlers for the map region, and a way to drop a pending frame. */
export interface PointerPosition {
  readonly onPointerMove: (event: PointerMoveEvent) => void;
  readonly onPointerLeave: (event: PointerLeaveEvent) => void;
  /** Drops the pending frame, if any. */
  readonly dispose: () => void;
}

/**
 * Reports the geographic position under a mouse or pen, at most once per
 * animation frame, for the cursor coordinates readout. Touch is ignored,
 * because a finger has no hover position. Leaving the map reports null and
 * drops any pending frame, except onto the cursor readout (`readoutPart`) or
 * the open credits popover: the readout grows to hold the coordinates and can
 * grow under a resting pointer, and the popover rises by that growth and can
 * come up under it, so the last position stays. The host then clears it from
 * the `onCursorLeave` of the readout or the credits; a host that shows the
 * position in a readout of its own clears it when the pointer leaves that
 * readout.
 *
 * @remarks `source` is read each time something needs it.
 *   A leave event's `relatedTarget` must be the browser's own, because a
 *   framework's leave event may name an element above what a private element
 *   draws.
 *
 * @param source Reads the host, the adapter and the callback when they are used.
 */
export function createPointerPosition(
  source: () => PointerPositionSource,
): PointerPosition {
  let frame = 0;
  let client = { x: 0, y: 0 };

  const dispose = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const report = () => {
    frame = 0;
    const { host, getAdapter, onPointerMove } = source();
    const adapter = getAdapter();
    if (!adapter || !host || !onPointerMove) {
      return;
    }
    const rect = host.getBoundingClientRect();
    onPointerMove(
      adapter.unproject({ x: client.x - rect.left, y: client.y - rect.top }),
    );
  };

  return {
    dispose,
    onPointerMove: (event) => {
      if (event.pointerType === "touch" || !source().onPointerMove) {
        return;
      }
      client = { x: event.clientX, y: event.clientY };
      if (frame === 0) {
        frame = requestAnimationFrame(report);
      }
    },
    onPointerLeave: (event) => {
      if (
        event.pointerType === "touch" ||
        isCursorReadout(event.relatedTarget)
      ) {
        return;
      }
      dispose();
      source().onPointerMove?.(null);
    },
  };
}
