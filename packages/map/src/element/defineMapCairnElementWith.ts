// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapDefaults } from "./defaults";
import { defineElement } from "./defineElement";
import type { MapCairnMapElementClass } from "./elementTypes";
import { mountMapCairnWith } from "./mount";

/**
 * Registers the `<mapcairn-map>` element, or one under another name, over the
 * defaults it is given. It is what `defineMapCairnElement` does with the
 * defaults of `@mapcairn/map`, and what `@mapcairn/sdk/browser` does with its
 * own. Asking twice is safe: a name that is taken by this definition is left as
 * it is.
 *
 * @param name - The tag name, with a hyphen in it.
 * @param defaults - What the definition is called, whether its element waits
 *   for `services`, and how a map's services are built and disposed.
 * @returns The element's class, or `undefined` where there is no browser.
 * @throws MapCairnError when `name` cannot name an element, or another element
 *   or another definition has it.
 * @internal
 */
export function defineMapCairnElementWith(
  name: string,
  defaults: MapDefaults,
): MapCairnMapElementClass | undefined {
  return defineElement(name, {
    definition: defaults.definition,
    waitsForServices: defaults.waitsForServices,
    themeWhenRemoved: defaults.themeWhenRemoved,
    mount: (element, options, slots) =>
      mountMapCairnWith(element, options, defaults, slots),
  });
}
