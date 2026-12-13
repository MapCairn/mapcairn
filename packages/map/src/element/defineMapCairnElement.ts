// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { defineMapCairnElementWith } from "./defineMapCairnElementWith";
import type { MapCairnMapElementClass } from "./elementTypes";
import { HOST_DEFAULTS } from "./hostDefaults";

/**
 * Registers the `<mapcairn-map>` element, or one under another name. The
 * element draws nothing until its `services` is set, to the whole of
 * `Services`. Asking twice is safe: a name that is taken by this definition is
 * left as it is. Nothing is registered by importing the package, and where
 * there is no browser this does nothing.
 *
 * `defineMapCairnElement` of `@mapcairn/sdk/browser` is the other definition of the
 * element, which brings defaults of its own. A page uses one of the two. They
 * differ on purpose in three things only: `services` is the whole of
 * `Services` here and the page's providers there, the element waits for
 * `services` here and draws at once there, and `data-theme` is written by
 * whatever theme source `services` holds here, and by the element itself there.
 * Every property and attribute otherwise behaves alike, removing `theme`
 * included, which returns the map to `system`. This definition adds nothing to
 * `HTMLElementTagNameMap`: declare the tag for your element type.
 *
 * @param name - The tag name, with a hyphen in it. `"mapcairn-map"` when left
 *   out. The element needs a height in the page's CSS. `styles.css` makes it a
 *   block once a map is drawn, under any name, from a rule with no
 *   specificity, so a rule of the page's own for `display` wins when it is in no
 *   layer or in a layer ordered after `mapcairn` (one in an earlier layer
 *   loses), and `hidden` still hides it.
 * @returns The element's class, or `undefined` where there is no browser.
 * @throws MapCairnError when `name` cannot name an element, or another element
 *   or another definition has it.
 * @example
 * ```ts
 * defineMapCairnElement();
 * const map = document.createElement("mapcairn-map") as MapCairnMapElement;
 * map.services = services;
 * document.body.append(map);
 * ```
 */
export function defineMapCairnElement(
  name = "mapcairn-map",
): MapCairnMapElementClass | undefined {
  return defineMapCairnElementWith(name, HOST_DEFAULTS);
}
