// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * What a component calls through an `ElementReference`: a property needs the
 * element, not an attribute, so C# passes the element and plain data and this
 * module does the assignment.
 */

/** Sets properties on the element once it is defined, so an object is never taken as text. */
export async function setOptions(element, options) {
  await customElements.whenDefined("mapcairn-map");
  Object.assign(element, options);
}

/** Calls the element's own method, which draws nothing until the map is. */
export function showResult(element, lat, lng) {
  element.showResult({ centre: { lat, lng } });
}

/** Reads a property back, to show that it holds an object and not text. */
export function aboutHeading(element) {
  return element.about?.heading ?? null;
}
