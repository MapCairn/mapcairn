// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { defineMapCairnElement } from "./defineMapCairnElement";
import type { MapCairnMapElementClass } from "./types";

/**
 * Registers the `<mapcairn-map>` element, or one under another name.
 *
 * @deprecated Use `defineMapCairnElement`, which does the same and has the name
 *   the `@mapcairn/map` route uses. This name is removed in a later minor
 *   release.
 * @param name - The tag name, with a hyphen in it. `"mapcairn-map"` when left
 *   out.
 * @returns The element's class, or `undefined` where there is no browser.
 * @throws MountMapError when `name` cannot name an element.
 */
export function defineMapElement(
  name?: string,
): MapCairnMapElementClass | undefined {
  return defineMapCairnElement(name);
}
