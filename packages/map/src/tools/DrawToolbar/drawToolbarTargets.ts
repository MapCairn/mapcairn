// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { FocusTargets } from "../../chrome/focusTargets";
import type { DrawToolbarElement } from "./DrawToolbarElement";

/**
 * Tells the focus targets where the toolbar's Shapes button is, so closing the
 * sheet over a drawing puts focus back on it. The button is the element's own
 * node, so it exists once the element has been given what it shows and has
 * drawn (`PrivateElement.flush`): call this after that, each time it is set.
 * The registry ignores a control that has left the page, so nothing is undone
 * when the toolbar goes.
 *
 * @param focus Where the button registers.
 * @param toolbar The drawn toolbar, or null while there is none.
 */
export function registerDrawToolbarTargets(
  focus: FocusTargets,
  toolbar: Pick<DrawToolbarElement, "shapesButton"> | null,
): void {
  focus.register("draw-shapes", toolbar?.shapesButton ?? null);
}
