// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { FocusName, FocusTargets } from "../focusTargets";
import type { EndStackElement } from "./EndStackElement";

/** The buttons of the stack that open a surface, which register as focus targets. */
export const END_STACK_TARGETS: readonly FocusName[] = [
  "map-options",
  "measure",
  "directions",
  "draw",
  "settings",
];

/**
 * Tells the focus targets where the stack's buttons are. The buttons are the
 * element's own nodes, so they exist once it has been given what it shows and
 * has drawn (`PrivateElement.flush`): call this after that, each time it is
 * set. A button that goes with its tool is released, and the registry ignores
 * one that has left the page, so nothing is undone when the stack goes.
 *
 * @param focus Where the buttons register.
 * @param stack The drawn stack, or null while there is none.
 */
export function registerEndStackTargets(
  focus: FocusTargets,
  stack: Pick<EndStackElement, "focusTargetButton"> | null,
): void {
  for (const name of END_STACK_TARGETS) {
    focus.register(name, stack?.focusTargetButton(name) ?? null);
  }
}
