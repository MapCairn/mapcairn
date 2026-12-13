// @vitest-environment node
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { MapCairnError, mountMapCairnWith } from "@mapcairn/map";
import { describe, expect, it, vi } from "vitest";
import { bundleDefaults } from "./services";

/**
 * Imports the entry, which needs the built SDK packages for their stylesheets,
 * and says so when they are missing, instead of a bare resolution error.
 */
async function loadEntry() {
  try {
    return await import("./index");
  } catch (error) {
    throw new Error(
      `The entry could not be imported. If the SDK packages are not built, run \`pnpm run build:sdk\` once before this test file. ${String(error)}`,
    );
  }
}

describe("the browser entry on a server", () => {
  it("runs where there is no document, window or custom element registry", () => {
    expect(typeof document).toBe("undefined");
    expect(typeof window).toBe("undefined");
    expect(typeof customElements).toBe("undefined");
  });

  it("imports without adding a global or reading the page", async () => {
    const before = Object.getOwnPropertyNames(globalThis).sort();
    const entry = await loadEntry();
    expect(Object.getOwnPropertyNames(globalThis).sort()).toEqual(before);
    expect(Object.keys(entry).sort()).toEqual(
      [
        "LayerError",
        "LocationError",
        "MapEngineError",
        "MapCairnError",
        "PortAbortError",
        "RoutingError",
        "SearchError",
        "ServiceError",
        "DEFAULT_SELECTION_LIMIT",
        "createMemoryFeatureSelection",
        "defineMapCairnElement",
        "failureKindForStatus",
        "featureRefKey",
        "mountMap",
      ].sort(),
    );
  });

  it("refuses to mount, says why and builds nothing", () => {
    const createMapAdapter = vi.fn();
    let thrown: unknown;
    try {
      mountMapCairnWith({} as never, {}, bundleDefaults(createMapAdapter));
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(MapCairnError);
    expect((thrown as MapCairnError).kind).toBe("server");
    expect((thrown as MapCairnError).message).toBe(
      "A map needs a browser. Draw it from code that runs in the page, not on the server.",
    );
    expect(createMapAdapter).not.toHaveBeenCalled();
  });

  it("defines no element and answers undefined, and the element's own file does the same", async () => {
    const { defineMapCairnElement } = await loadEntry();
    expect(defineMapCairnElement()).toBeUndefined();
    expect(defineMapCairnElement("other-map")).toBeUndefined();
    const before = Object.getOwnPropertyNames(globalThis).sort();
    await import("./element/register");
    expect(Object.getOwnPropertyNames(globalThis).sort()).toEqual(before);
    expect(typeof customElements).toBe("undefined");
  });

  it("does the same through mountMap, which is what a page imports", async () => {
    const { mountMap } = await loadEntry();
    expect(() => mountMap({} as never)).toThrow(MapCairnError);
  });
});
