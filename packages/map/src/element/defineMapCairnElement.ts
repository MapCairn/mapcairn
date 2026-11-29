// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapDefaults } from "./defaults";
import { defineElement } from "./defineElement";
import type { MapCairnMapElementClass } from "./elementTypes";
import { HOST_DEFAULTS } from "./hostDefaults";
import { mountMapCairn } from "./mount";

/**
 * Registers the `<mapcairn-map>` element, or one under another name. The
 * element draws nothing until its `services` is set, to the whole of
 * `Services`. Asking twice is safe: a name that is taken by this definition is
 * left as it is. Nothing is registered by importing the package, and where
 * there is no browser this does nothing.
 *
 * `defineMapElement` of `@mapcairn/sdk/browser` is the other definition of the
 * element, which brings defaults of its own. A page uses one of the two.
 *
 * @param name - The tag name, with a hyphen in it. `"mapcairn-map"` when left
 *   out. The element needs `display: block` and a height in the page's CSS.
 * @param defaults - Internal, for `@mapcairn/sdk/browser`, which has defaults
 *   of its own for the ports, and not supported outside it. Leave it out.
 * @returns The element's class, or `undefined` where there is no browser.
 * @throws MountMapError when `name` cannot name an element, or another element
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
  defaults: MapDefaults = HOST_DEFAULTS,
): MapCairnMapElementClass | undefined {
  return defineElement(name, {
    definition: defaults.definition,
    waitsForServices: defaults.waitsForServices,
    themeWhenRemoved: defaults.themeWhenRemoved,
    mount: (element, options, slots) =>
      mountMapCairn(element, options, defaults, slots),
  });
}
