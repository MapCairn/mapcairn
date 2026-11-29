// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * The message store a page makes and hands to its map, so the page and the map
 * speak one language and a retry in the map is the page's retry too.
 */
import { FakeMessageCatalogue, type MessageStore } from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";
import { MountMapError } from "./MountMapError";

afterEach(destroyMounted);

const AFRIKAANS = new FakeMessageCatalogue({
  language: "af",
  overrides: { "chrome.endStack.mapOptions": "Kaartopsies" },
});

/** A store that holds Afrikaans, with a retry the test can watch. */
function afrikaansStore(): MessageStore & { readonly retry: () => void } {
  const state = { messages: AFRIKAANS, failed: null, retrying: false };
  return {
    getState: () => state,
    getInitialState: () => state,
    subscribe: () => () => undefined,
    retry: vi.fn(),
  };
}

describe("a mounted map given the page's message store", () => {
  it("speaks the language the store holds, whatever its own services say", async () => {
    const element = container();
    await drawn(
      mountOn(element, harness(), {
        tools: ["map-options"],
        // The map reads a store only for a page that offers languages.
        languages: [{ tag: "af", label: "Afrikaans", messages: {} }],
        messageStore: afrikaansStore(),
      }),
    );

    expect(await button(element, "Kaartopsies")).toBeDefined();
  });

  it("speaks English from its own store when none is given", async () => {
    const element = container();
    await drawn(mountOn(element, harness(), { tools: ["map-options"] }));

    expect(await button(element, "Map options")).toBeDefined();
  });

  it.each([
    ["text", "af"],
    ["an object with no store in it", {}],
    ["a store with no retry", { getState: () => 1, subscribe: () => 1 }],
  ])("refuses %s, naming the option", (_what, store) => {
    expect(() =>
      mountOn(container(), harness(), { messageStore: store as never }),
    ).toThrow(MountMapError);
    expect(() =>
      mountOn(container(), harness(), { messageStore: store as never }),
    ).toThrow(/messageStore/);
  });
});
