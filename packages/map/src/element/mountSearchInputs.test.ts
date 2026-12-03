// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * What the chrome of a mounted map hands the search pill, which reads neither
 * the page nor the services: the announcer, and the page's suggestion provider.
 */
import {
  FakeSearchProvider,
  FakeSuggestionProvider,
  type SearchResult,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";
import type { MapCairnOptions } from "./types";

afterEach(destroyMounted);

const PLACE: SearchResult = {
  id: "ben",
  label: "Ben Nevis",
  centre: { lat: 56.8, lng: -5 },
};

async function mounted(options: MapCairnOptions) {
  const element = container();
  await drawn(mountOn(element, harness(), { tools: ["search"], ...options }));
  const input = await vi.waitFor(() => {
    const found = element.querySelector<HTMLInputElement>('[role="combobox"]');
    expect(found).not.toBeNull();
    return found as HTMLInputElement;
  });
  return { element, input };
}

function typeInto(input: HTMLInputElement, text: string): void {
  const set = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;
  set?.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("what the chrome hands the search pill", () => {
  it("includes the announcer, which says how many places a search found", async () => {
    const search = new FakeSearchProvider();
    search.setDefaultResults([PLACE]);
    const { element, input } = await mounted({ services: { search } });

    typeInto(input, "Ben");
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );

    await vi.waitFor(() =>
      expect(
        element.querySelector('[data-testid="live-region-polite"]')
          ?.textContent,
      ).toBe("1 result"),
    );
  });

  it("includes the catalogue, whose words answer a pair of coordinates without a search", async () => {
    const search = new FakeSearchProvider();
    const { element, input } = await mounted({ services: { search } });

    typeInto(input, "-26.2041, 28.0473");
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );

    await vi.waitFor(() =>
      expect(element.querySelector('[role="option"]')?.textContent).toContain(
        "Coordinates 26.20410° S, 28.04730° E",
      ),
    );
    expect(search.searchCalls).toHaveLength(0);
  });

  it("includes the page's suggestion provider, asked as the person types", async () => {
    const suggestions = new FakeSuggestionProvider();
    suggestions.setDefaultResults([PLACE]);
    const { input } = await mounted({
      services: { search: new FakeSearchProvider(), suggestions },
    });

    typeInto(input, "Ben");

    await vi.waitFor(() => expect(suggestions.suggestCalls).toHaveLength(1));
  });
});
