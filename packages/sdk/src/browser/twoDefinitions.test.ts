// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The element has two definitions, `@mapcairn/map`'s, which needs `services`,
 * and the bundle's, which draws with defaults. Element names are global to a
 * page, so a page that registers one name through both is told, and does not
 * get whichever came first.
 */
import {
  defineMapCairnElement as defineMapPackageElement,
  MountMapError,
} from "@mapcairn/map";
import { describe, expect, it } from "vitest";
import { defineMapCairnElement as defineBundleElement } from "./element/defineMapCairnElement";
// biome-ignore lint/suspicious/noDeprecatedImports: this file tests the deprecated alias
import { defineMapElement } from "./element/defineMapElement";

/** What a call threw, as the error it must be. */
function refusal(define: () => unknown): MountMapError {
  try {
    define();
  } catch (error) {
    expect(error).toBeInstanceOf(MountMapError);
    expect((error as MountMapError).kind).toBe("invalid-option");
    return error as MountMapError;
  }
  throw new Error("It did not throw.");
}

function expectBothNamed(message: string, name: string): void {
  expect(message).toContain(`"${name}"`);
  expect(message).toContain("defineMapCairnElement from @mapcairn/map");
  expect(message).toContain("defineMapCairnElement from @mapcairn/sdk/browser");
}

describe("registering both definitions on one page", () => {
  it("fails naming the two entries when the bundle's comes second", () => {
    defineMapPackageElement("test-map-first");
    const { message } = refusal(() => defineBundleElement("test-map-first"));
    expectBothNamed(message, "test-map-first");
  });

  it("fails naming the two entries when the map package's comes second", () => {
    defineBundleElement("test-bundle-first");
    const { message } = refusal(() =>
      defineMapPackageElement("test-bundle-first"),
    );
    expectBothNamed(message, "test-bundle-first");
  });

  it("keeps the 0.2.0 mark off the map package's element, so a 0.2.0 bundle that comes second says the name is taken", () => {
    defineMapPackageElement("test-map-before-earlier");
    const registered = customElements.get("test-map-before-earlier");
    // What 0.2.0's `defineElement` asks of a class that has the name: with this
    // mark it takes the class for its own and says nothing, and its tags stay
    // empty, because the element waits for `services`. Without it, it throws.
    expect(Reflect.has(registered as object, "mapcairnMapElement")).toBe(false);
  });

  it("keeps the 0.2.0 mark on the bundle's element, so two releases of it do not throw", () => {
    defineBundleElement("test-bundle-before-earlier");
    const registered = customElements.get("test-bundle-before-earlier");
    expect(Reflect.has(registered as object, "mapcairnMapElement")).toBe(true);
  });

  it("reads an element of an earlier bundle, which says nothing about its definition, as the bundle's", () => {
    // The class of a 0.2.0 bundle carries this mark and no other.
    class Earlier extends HTMLElement {
      static readonly mapcairnMapElement = true;
    }
    customElements.define("test-earlier-bundle", Earlier);
    expect(defineBundleElement("test-earlier-bundle")).toBe(Earlier);
    const { message } = refusal(() =>
      defineMapPackageElement("test-earlier-bundle"),
    );
    expectBothNamed(message, "test-earlier-bundle");
  });
});

describe("calling one definition twice", () => {
  it.each([
    ["defineMapCairnElement of map", defineMapPackageElement, "test-map-twice"],
    [
      "defineMapCairnElement of the bundle",
      defineBundleElement,
      "test-bundle-twice",
    ],
  ])(
    "%s leaves the name as it is and answers with its class",
    (_, define, name) => {
      const first = define(name);
      expect(first).toBeDefined();
      expect(define(name)).toBe(first);
    },
  );
});

describe("the deprecated defineMapElement", () => {
  it("registers the same element as defineMapCairnElement, through the same definition", () => {
    const registered = defineMapElement("test-deprecated-name");
    expect(registered).toBeDefined();
    expect(defineBundleElement("test-deprecated-name")).toBe(registered);
    const { message } = refusal(() =>
      defineMapPackageElement("test-deprecated-name"),
    );
    expectBothNamed(message, "test-deprecated-name");
  });
});
