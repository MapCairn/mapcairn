// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { defineMapCairnElement } from "./defineMapCairnElement";
import { defineMapCairnElementWith } from "./defineMapCairnElementWith";
import { HOST_DEFAULTS } from "./hostDefaults";
import { MountMapError } from "./MountMapError";

describe("the public definition", () => {
  it("takes the tag name only and always uses the host defaults", () => {
    // Called as a script would, with a second argument the type no longer allows.
    const define = defineMapCairnElement as (
      name: string,
      extra: unknown,
    ) => unknown;
    define("test-public-ignores-extra", {
      ...HOST_DEFAULTS,
      definition: "something else",
    });
    expect(() =>
      defineMapCairnElementWith("test-public-ignores-extra", {
        ...HOST_DEFAULTS,
        definition: "another definition",
      }),
    ).toThrow(MountMapError);
    expect(() =>
      defineMapCairnElement("test-public-ignores-extra"),
    ).not.toThrow();
  });
});

describe("defineMapCairnElementWith", () => {
  it("registers the element under the definition of the defaults it is given", () => {
    const defaults = { ...HOST_DEFAULTS, definition: "a bundle's definition" };
    const first = defineMapCairnElementWith("test-with-defaults", defaults);
    expect(first).toBeDefined();
    expect(defineMapCairnElementWith("test-with-defaults", defaults)).toBe(
      first,
    );
    expect(() => defineMapCairnElement("test-with-defaults")).toThrow(
      MountMapError,
    );
  });
});
