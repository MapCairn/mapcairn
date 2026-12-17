// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { definePrivateElements, ELEMENT_DEFINITIONS } from "./elements";

describe("the private elements", () => {
  it("are defined under one name for each entry of the definitions, in their order", () => {
    const tags = definePrivateElements();

    expect(Object.keys(tags)).toEqual(Object.keys(ELEMENT_DEFINITIONS));
    expect(new Set(Object.values(tags)).size).toBe(
      Object.keys(ELEMENT_DEFINITIONS).length,
    );
  });

  it("are custom elements the page knows by those names", () => {
    for (const tag of Object.values(definePrivateElements())) {
      expect(customElements.get(tag), tag).toBeDefined();
    }
  });

  it("are defined once, so a second call gives the same names", () => {
    expect(definePrivateElements()).toEqual(definePrivateElements());
  });
});
