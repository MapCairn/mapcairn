// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapController } from "../controller/types";
import { isInputMethodKey } from "../ui/inputMethod";

/** The map whose element last held focus or was clicked, so it owns the next Escape with nothing focused. */
let lastActive: HTMLElement | null = null;

/**
 * Closes the open surface with Escape from anywhere in one map's element, such
 * as the measure toolbar, and from the page itself when nothing has focus, as
 * after the focused control was removed with its tool. An Escape in another
 * part of the page, or in another map, is left to it. A control that uses
 * Escape itself prevents its default, so it is not handled twice, and one
 * that an input method is handling is left to it.
 *
 * When nothing on the page has focus, only the map that was used last answers,
 * so one Escape closes one surface; the key is then marked handled and the
 * other maps leave it alone. Returns the function that stops listening.
 *
 * @remarks The listener is on the document, because a keydown with no focus
 *   target goes to the page's body, which is outside the element.
 */
export function closeOnEscape(
  element: HTMLElement,
  controller: Pick<MapController, "escape">,
): () => void {
  const doc = element.ownerDocument;
  const markActive = () => {
    lastActive = element;
  };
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
    const inside = target instanceof Node && element.contains(target);
    if (!inside && !nowhere) return;
    if (inside) markActive();
    // Nothing focused: only the last map used answers. A map that has not been
    // used yet still answers when it is the only one on the page.
    if (nowhere && lastActive !== null && lastActive !== element) return;
    controller.escape();
    event.preventDefault();
  };
  element.addEventListener("focusin", markActive);
  element.addEventListener("pointerdown", markActive);
  doc.addEventListener("keydown", onKeyDown);
  return () => {
    element.removeEventListener("focusin", markActive);
    element.removeEventListener("pointerdown", markActive);
    doc.removeEventListener("keydown", onKeyDown);
    if (lastActive === element) lastActive = null;
  };
}
