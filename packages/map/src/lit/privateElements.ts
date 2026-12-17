// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { ELEMENT_DEFINITIONS } from "./elements";
import { createLazyDefinition } from "./lazyDefinition";

/**
 * The tag names this copy of the package defined its private elements under,
 * one for each key of `ELEMENT_DEFINITIONS`. Type only: nothing here loads Lit.
 */
export type PrivateElementTags = {
  readonly [Key in keyof typeof ELEMENT_DEFINITIONS]: string;
};

/**
 * The private elements of this copy of the package. Lit is loaded inside the
 * definition, never as this package is imported: its browser build extends
 * `HTMLElement` as it is evaluated, which a server bundle that takes the
 * `browser` condition cannot do. The mounted map (`createMountedMap`) loads them before it draws.
 */
export const privateElements = createLazyDefinition<PrivateElementTags>(
  async () => (await import("./elements")).definePrivateElements(),
);
