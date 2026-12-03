// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { announceZoom, type Message } from "@mapcairn/core";

/** How long the zoom must settle before its level is announced. */
export const ZOOM_ANNOUNCE_DELAY_MS = 600;

/** The announcer of a zoom level: the zoom the person has settled on. */
export interface ZoomAnnouncement {
  /** Starts, or restarts, the wait before the settled zoom is announced. */
  request(): void;
  /** Pushes a waiting request back; it does nothing when none is waiting. */
  zoomChanged(): void;
  /** Drops a waiting request, so nothing is announced after the map is gone. */
  dispose(): void;
}

/**
 * Announces the settled zoom level, politely and once, after every zoom the
 * person makes: call `request` for each one (the zoom buttons, the zoom keys
 * and the engine's own gestures). Zooms made in code, such as restoring a
 * permalink, flying to a search result or a basemap's zoom limits, are never
 * requested, so they stay silent.
 *
 * @remarks Each `request` restarts a {@link ZOOM_ANNOUNCE_DELAY_MS} timer, and
 *   so does `zoomChanged` while one is waiting (a button's animation), so a
 *   gesture of many steps is read once, at its final level. The request ends
 *   when it is announced, so a later change made in code stays silent. The
 *   shared announcer also drops a repeat of the same message.
 *
 * @param announce - Says a message politely.
 * @param currentZoom - The map's zoom now, read when the timer ends.
 */
export function createZoomAnnouncement(
  announce: (message: Message) => void,
  currentZoom: () => number,
): ZoomAnnouncement {
  let timer: ReturnType<typeof setTimeout> | null = null;

  function dispose(): void {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function request(): void {
    dispose();
    timer = setTimeout(() => {
      timer = null;
      announce(announceZoom(currentZoom()));
    }, ZOOM_ANNOUNCE_DELAY_MS);
  }

  function zoomChanged(): void {
    if (timer !== null) {
      request();
    }
  }

  return { request, zoomChanged, dispose };
}
