// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ReadingDirection } from "@mapcairn/core";
import { useSyncExternalStore } from "react";
import { pageReadingDirection } from "./readingDirection";

function serverDirection(): ReadingDirection {
  return "ltr";
}

/**
 * The reading direction of the page ({@link pageReadingDirection}), for a
 * React reader. It is `"ltr"` on the server and during hydration, then follows
 * the page, including a change made while the page is open. Deletable once its
 * callers are not React.
 */
export function useReadingDirection(): ReadingDirection {
  return useSyncExternalStore(
    pageReadingDirection.subscribe,
    pageReadingDirection.getSnapshot,
    serverDirection,
  );
}
