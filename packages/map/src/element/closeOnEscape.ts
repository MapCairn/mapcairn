// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapController } from "../controller/types";
import { isInputMethodKey } from "../ui/inputMethod";

/**
 * Closes the open surface with Escape from anywhere in one map's element, such
 * as the measure toolbar, and from the page itself when nothing has focus, as
 * after the focused control was removed with its tool. An Escape in another
 * part of the page, or in another map, is left to it. A control that uses
 * Escape itself prevents its default, so it is not handled twice, and one
 * that an input method is handling is left to it. Returns the function that stops listening.
 *
 * @remarks The listener is on the document, because a keydown with no focus
 *   target goes to the page's body, which is outside the element.
 */
export function closeOnEscape(
  element: HTMLElement,
  controller: Pick<MapController, "escape">,
): () => void {
  const doc = element.ownerDocument;
  const onKeyDown = (event: KeyboardEvent) => {
    if (
      event.key !== "Escape" ||
      event.defaultPrevented ||
      isInputMethodKey(event)
    ) {
      return;
    }
    const { target } = event;
    const nowhere = target === doc.body || target === doc.documentElement;
    if (nowhere || (target instanceof Node && element.contains(target))) {
      controller.escape();
    }
  };
  doc.addEventListener("keydown", onKeyDown);
  return () => doc.removeEventListener("keydown", onKeyDown);
}
