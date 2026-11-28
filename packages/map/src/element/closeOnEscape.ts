// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapController } from "../controller/types";

/**
 * Closes the open surface with Escape from anywhere in one map's element, such
 * as the measure toolbar, and from nowhere else, so another map on the page
 * keeps its own. A control that uses Escape itself prevents its default, so it
 * is not handled twice. Returns the function that stops listening.
 */
export function closeOnEscape(
  element: HTMLElement,
  controller: Pick<MapController, "escape">,
): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && !event.defaultPrevented) {
      controller.escape();
    }
  };
  element.addEventListener("keydown", onKeyDown);
  return () => element.removeEventListener("keydown", onKeyDown);
}
