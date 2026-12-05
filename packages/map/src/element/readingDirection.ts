// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ReadingDirection } from "@mapcairn/core";

/**
 * The reading direction of the page, from `dir` on `<html>`, as a store with
 * no framework. It is for the few parts that hand a direction to a library (a
 * slider's thumb, a group's arrow keys) rather than rely on CSS logical
 * properties.
 */
export const pageReadingDirection = {
  /** The direction now: `"rtl"` when `<html dir="rtl">`, otherwise `"ltr"`. */
  getSnapshot(): ReadingDirection {
    return document.documentElement.getAttribute("dir") === "rtl"
      ? "rtl"
      : "ltr";
  },
  /** Calls `listener` after `dir` on `<html>` changes. Returns how to stop. */
  subscribe(listener: () => void): () => void {
    const observer = new MutationObserver(listener);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["dir"],
    });
    return () => observer.disconnect();
  },
};
