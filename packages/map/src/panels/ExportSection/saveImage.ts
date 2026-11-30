// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapImageDrawing, MapImageOptions } from "@mapcairn/core";

/**
 * What to ask the map for: the credits, when there are any, and the shapes
 * drawn over the map. With neither, nothing, so the engine's own defaults apply.
 */
export function imageOptions(
  credits: string | undefined,
  drawing: MapImageDrawing | undefined,
): MapImageOptions | undefined {
  const options = {
    ...(credits ? { attribution: credits } : {}),
    ...(drawing ? { drawing } : {}),
  };
  return Object.keys(options).length > 0 ? options : undefined;
}

/** `map-2026-11-09.png`: the day it was saved, in the person's own time. */
export function filenameFor(date: Date): string {
  const day = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
  return `map-${day}.png`;
}

/** Hands a blob to the browser as a file download, then frees it. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  // The download has started by the time the task ends.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
