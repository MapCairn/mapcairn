// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * Test support for a page that draws `<mapcairn-map>`: the module `@mapcairn/map`
 * with `defineMapCairnElement` swapped for a stand-in that defines the tag over
 * a plain element. The stand-in keeps the properties the page sets and has the
 * container the host draws its brand into, and takes the commands it is given, which is all the host reads. The
 * real element is covered in `packages/map` and by the browser tests.
 *
 * Use it from a `vi.mock` factory, importing it inside the factory because
 * `vi.mock` runs before the file's imports:
 *
 * `vi.mock("@mapcairn/map", async (importOriginal) => (await import("./mapElementStandIn")).withStandInElement(await importOriginal()))`
 */
export function withStandInElement<Module extends object>(
  original: Module,
): Module {
  return {
    ...original,
    defineMapCairnElement: () => {
      if (customElements.get("mapcairn-map") !== undefined) {
        return;
      }
      customElements.define(
        "mapcairn-map",
        class extends HTMLElement {
          readonly brand = document.createElement("div");
          services: unknown;
          messageStore: unknown;
          readonly registerCommands = () => () => undefined;
        },
      );
    },
  };
}
