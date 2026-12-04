// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LatLng, MapAdapter, PixelPoint } from "@mapcairn/core";

/** How long a still press must last to count as a long-press, in milliseconds. */
export const LONG_PRESS_DELAY_MS = 500;

/** How far, in CSS pixels, the pointer may wander before the press is cancelled. */
export const LONG_PRESS_TOLERANCE_PX = 10;

/** Where a long-press (or right-click) happened. */
export interface MapLongPressEvent {
  /** The map position under the press. */
  readonly latlng: LatLng;
  /** Pixels from the top-left corner of the map host. */
  readonly point: PixelPoint;
}

/** What a long-press reads at the moment it needs it. */
export interface LongPressSource {
  /** The map region element; points are measured from its top-left corner. Null while there is none. */
  readonly host: HTMLElement | null;
  /** Returns the mounted adapter, or null while there is none. */
  readonly getAdapter: () => MapAdapter | null;
  /** Called once per long-press. Without it, presses are ignored. */
  readonly onLongPress?: (event: MapLongPressEvent) => void;
}

/** The part of a pointer event a long-press reads. */
export interface LongPressPointer {
  readonly pointerId: number;
  readonly isPrimary: boolean;
  readonly button: number;
  readonly clientX: number;
  readonly clientY: number;
}

/** The part of a context-menu event a long-press reads. */
export interface LongPressContextMenu {
  readonly clientX: number;
  readonly clientY: number;
  readonly preventDefault: () => void;
}

/** A long-press detector: the handlers for the map host, and its two controls. */
export interface LongPress {
  readonly onPointerDown: (event: LongPressPointer) => void;
  readonly onPointerMove: (event: LongPressPointer) => void;
  readonly onPointerUp: (event: LongPressPointer) => void;
  readonly onPointerCancel: (event: LongPressPointer) => void;
  readonly onContextMenu: (event: LongPressContextMenu) => void;
  /** Cancels a pending press. Call it when the map moves. */
  readonly cancel: () => void;
  /**
   * Returns true, once, for the engine click that follows a long-press, so the
   * caller can drop it. A new press clears the flag, so a missing engine click
   * never swallows a later one.
   */
  readonly consumeClick: () => boolean;
}

interface Press {
  readonly pointerId: number;
  readonly x: number;
  readonly y: number;
  readonly timer: ReturnType<typeof setTimeout>;
}

/**
 * Long-press on the map, implemented once with pointer events so it behaves
 * the same on every engine. A press fires after {@link LONG_PRESS_DELAY_MS}
 * unless the pointer moves more than {@link LONG_PRESS_TOLERANCE_PX}, a second
 * pointer joins (pinch), the pointer is released or cancelled, or the map
 * moves (`cancel`). Right-click fires it at once and suppresses the browser's
 * context menu.
 *
 * @remarks Android raises `contextmenu` during a touch long-press as well, so a
 *   press fires at most once whichever comes first. Only the primary button
 *   starts a timed press. It holds no React and no DOM of its own: `source` is
 *   read each time something needs it, so it may change between events.
 *
 * @param source Reads the host, the adapter and the callback when they are used.
 */
export function createLongPress(source: () => LongPressSource): LongPress {
  let press: Press | null = null;
  const pointers = new Set<number>();
  let firedForPress = false;
  let suppressClick = false;

  const cancel = () => {
    if (press) {
      clearTimeout(press.timer);
      press = null;
    }
  };

  const fire = (clientX: number, clientY: number) => {
    const { host, getAdapter, onLongPress } = source();
    const adapter = getAdapter();
    if (!adapter || !host || !onLongPress) {
      return;
    }
    const rect = host.getBoundingClientRect();
    const point = { x: clientX - rect.left, y: clientY - rect.top };
    firedForPress = true;
    suppressClick = true;
    onLongPress({ latlng: adapter.unproject(point), point });
  };

  const canFire = () => {
    const { onLongPress, getAdapter } = source();
    return Boolean(onLongPress && getAdapter());
  };

  const release = (event: LongPressPointer) => {
    pointers.delete(event.pointerId);
    if (press?.pointerId === event.pointerId) {
      cancel();
    }
  };

  return {
    cancel,
    consumeClick: () => {
      const suppressed = suppressClick;
      suppressClick = false;
      return suppressed;
    },
    onPointerDown: (event) => {
      if (event.isPrimary) {
        pointers.clear();
      }
      pointers.add(event.pointerId);
      cancel();
      if (pointers.size > 1) {
        return;
      }
      firedForPress = false;
      suppressClick = false;
      if (event.button !== 0 || !canFire()) {
        return;
      }
      const { clientX, clientY } = event;
      press = {
        pointerId: event.pointerId,
        x: clientX,
        y: clientY,
        timer: setTimeout(() => {
          press = null;
          fire(clientX, clientY);
        }, LONG_PRESS_DELAY_MS),
      };
    },
    onPointerMove: (event) => {
      if (!press || press.pointerId !== event.pointerId) {
        return;
      }
      const distance = Math.hypot(
        event.clientX - press.x,
        event.clientY - press.y,
      );
      if (distance > LONG_PRESS_TOLERANCE_PX) {
        cancel();
      }
    },
    onPointerUp: release,
    onPointerCancel: release,
    onContextMenu: (event) => {
      if (!canFire()) {
        return;
      }
      event.preventDefault();
      if (firedForPress) {
        return;
      }
      cancel();
      fire(event.clientX, event.clientY);
    },
  };
}
