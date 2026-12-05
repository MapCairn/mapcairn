// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** The attributes that are written again with each draw. None takes an address. */
export type RewrittenAttribute =
  | "aria-busy"
  | "aria-label"
  | "aria-roledescription"
  | "data-projection"
  | "data-state"
  | "data-zoom";

/**
 * Sets an attribute only when the element does not already hold the value.
 * The interface is drawn again for every animation frame of a pan or a zoom,
 * and writing an unchanged value is still a write the browser has to check, so
 * what a redraw repeats goes through here.
 */
export function setAttributeIfChanged(
  element: Element,
  name: RewrittenAttribute,
  value: string,
): void {
  if (element.getAttribute(name) !== value) {
    element.setAttribute(name, value);
  }
}

/** Sets `className` only when it differs, for the same reason as {@link setAttributeIfChanged}. */
export function setClassNameIfChanged(
  element: Element,
  className: string,
): void {
  if (element.className !== className) {
    element.className = className;
  }
}

/** Sets the text of an element only when it differs, which keeps its text node. */
export function setTextIfChanged(element: Element, text: string): void {
  if (element.textContent !== text) {
    element.textContent = text;
  }
}
