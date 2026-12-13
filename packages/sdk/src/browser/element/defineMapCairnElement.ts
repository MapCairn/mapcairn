// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { defineMapCairnElementWith } from "@mapcairn/map";
import { BUNDLE_DEFAULTS } from "../mountMap";
import type { MapCairnMapElementClass } from "./types";

/**
 * Registers the `<mapcairn-map>` element, or one under another name. Asking
 * twice is safe: a name that is taken is left as it is. A page that loads
 * `browser-element.js` needs no call, because that file registers the element
 * itself.
 *
 * This is the bundle's definition of the element, which draws with defaults of
 * its own. `defineMapCairnElement` of `@mapcairn/map` is the other, which needs
 * `services`; a page uses one of the two. They differ on purpose in three
 * things only: `services` is the page's providers here and the whole of
 * `Services` there, the element draws at once here and waits for `services`
 * there, and this element writes `data-theme` on itself where the other leaves
 * it to the theme source in `services`. Every property and attribute
 * otherwise behaves alike, removing `theme` included, which returns the map to
 * `system`.
 *
 * Nothing here adds `mapcairn-map` to `HTMLElementTagNameMap`, so the types of
 * this entry and of `@mapcairn/sdk` load together. Declare the tag for your
 * element type, as the guide "Embed a map" shows.
 *
 * @param name - The tag name, with a hyphen in it. `"mapcairn-map"` when left
 *   out. Any name is a block once a map is drawn in it, from a rule the
 *   stylesheet gives no specificity (the default name from the first paint), so
 *   a rule of the page's own for `display` wins and `hidden` still hides the
 *   element. `browser.css` has no layer to rank below the page's rules.
 * @returns The element's class, or `undefined` where there is no browser.
 * @throws MapCairnError when `name` cannot name an element.
 * @example
 * ```ts
 * defineMapCairnElement();
 * document.body.append(document.createElement("mapcairn-map"));
 * ```
 */
export function defineMapCairnElement(
  name = "mapcairn-map",
): MapCairnMapElementClass | undefined {
  // The same class, typed with what this element takes: providers as `services`.
  return defineMapCairnElementWith(name, BUNDLE_DEFAULTS) as
    | MapCairnMapElementClass
    | undefined;
}
