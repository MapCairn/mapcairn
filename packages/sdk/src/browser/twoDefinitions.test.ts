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
  MapCairnError,
} from "@mapcairn/map";
import { describe, expect, it } from "vitest";
import { defineMapCairnElement as defineBundleElement } from "./element/defineMapCairnElement";

/** What a call threw, as the error it must be. */
function refusal(define: () => unknown): MapCairnError {
  try {
    define();
  } catch (error) {
    expect(error).toBeInstanceOf(MapCairnError);
    expect((error as MapCairnError).kind).toBe("invalid-option");
    return error as MapCairnError;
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

describe("the statics that published bundles detect each other by", () => {
  // Every published bundle, `0.2.0` included, reads these names and values off
  // a class that holds an element name, so changing one breaks a page that
  // loads two releases. They are internal and left out of the API reports,
  // and this is what freezes them.
  const statics = (name: string): Record<string, unknown> =>
    customElements.get(name) as unknown as Record<string, unknown>;

  it("stamps the bundle's class with its mark and the stable definition id, and no mark for services", () => {
    defineBundleElement("test-statics-bundle");
    const registered = statics("test-statics-bundle");
    expect(registered.mapcairnMapElement).toBe(true);
    expect(registered.mapcairnDefinition).toBe(
      "defineMapElement from @mapcairn/sdk/browser",
    );
    expect(Reflect.has(registered, "mapcairnServicesElement")).toBe(false);
  });

  it("stamps the map package's class with the services mark and its own definition, and not the bundle's mark", () => {
    defineMapPackageElement("test-statics-map");
    const registered = statics("test-statics-map");
    expect(registered.mapcairnServicesElement).toBe(true);
    expect(registered.mapcairnDefinition).toBe(
      "defineMapCairnElement from @mapcairn/map",
    );
    expect(Reflect.has(registered, "mapcairnMapElement")).toBe(false);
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

describe("a class stamped by a published bundle", () => {
  /** What 0.4.0 and 0.5.0 stamp as `mapcairnDefinition`: a stable id, not the function's name. */
  const PUBLISHED_ID = "defineMapElement from @mapcairn/sdk/browser";

  it("is accepted by this bundle and refused by the map package, which names both entries", () => {
    class Published extends HTMLElement {
      static readonly mapcairnMapElement = true;
      static readonly mapcairnDefinition = PUBLISHED_ID;
    }
    customElements.define("test-published-bundle", Published);
    expect(defineBundleElement("test-published-bundle")).toBe(Published);
    const { message } = refusal(() =>
      defineMapPackageElement("test-published-bundle"),
    );
    expectBothNamed(message, "test-published-bundle");
  });

  it("is what this bundle stamps on its own class, so releases agree", () => {
    defineBundleElement("test-bundle-stamp");
    const registered = customElements.get("test-bundle-stamp") as object;
    expect(Reflect.get(registered, "mapcairnDefinition")).toBe(PUBLISHED_ID);
  });
});
