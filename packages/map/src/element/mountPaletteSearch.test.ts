// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The Search row of a mounted map's palette, and what it asks of the search
 * box. The row hands the typed text over only when it is chosen: typing in the
 * palette sends nothing anywhere.
 */
import {
  FakeLayerSource,
  FakeLocationProvider,
  FakeRoutingProvider,
  FakeSearchProvider,
  FakeSuggestionProvider,
  type MapCommandGroup,
  SAMPLE_TILE_LAYER,
  type SearchResult,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mount,
  remember,
} from "./elementTestHarness";
import type { MapCairnOptions, MapHandle } from "./types";

afterEach(() => {
  vi.restoreAllMocks();
  destroyMounted();
});

const PLACE: SearchResult = {
  id: "ben",
  label: "Ben Nevis",
  center: { lat: 56.8, lng: -5 },
};

const GROUP: MapCommandGroup = { id: "host", title: "Mine", order: 0 };

interface Mounted {
  readonly element: HTMLElement;
  readonly handle: MapHandle;
  readonly search: FakeSearchProvider;
  readonly suggestions: FakeSuggestionProvider;
}

async function mapWith(options: MapCairnOptions = {}): Promise<Mounted> {
  const search = new FakeSearchProvider();
  const suggestions = new FakeSuggestionProvider();
  const element = container();
  const handle = remember(
    mount(
      element,
      {
        tools: ["search", "settings"],
        ...options,
        services: { search, suggestions, ...options.services },
      },
      harness().dependencies,
    ),
  );
  await drawn(handle);
  await vi.waitFor(() =>
    expect(element.querySelector("[data-map-host]")).not.toBeNull(),
  );
  if (options.tools === undefined || options.tools.includes("search")) {
    await vi.waitFor(() => expect(pillInput(element)).not.toBeNull());
  }
  return { element, handle, search, suggestions };
}

const pillInput = (element: HTMLElement) =>
  element.querySelector<HTMLInputElement>(
    '[data-testid="location-search-input"]',
  );

const paletteInput = (element: HTMLElement) =>
  element.querySelector<HTMLInputElement>('[data-testid="palette-input"]');

function find<T extends Element>(look: () => T | null | undefined): Promise<T> {
  return vi.waitFor(() => {
    const found = look();
    expect(found).toBeTruthy();
    return found as T;
  });
}

/** Opens the palette and types `text`. */
async function openAndType(
  { element, handle }: Mounted,
  text: string,
): Promise<HTMLInputElement> {
  handle.openCommandPalette();
  const field = await find(() => paletteInput(element));
  field.value = text;
  field.dispatchEvent(new Event("input", { bubbles: true }));
  return field;
}

function enter(field: HTMLElement): void {
  field.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    }),
  );
}

/** The titles of the palette's rows, with the heading of each group before its rows. */
function listing(element: HTMLElement): string[] {
  return [
    ...element.querySelectorAll(
      'dialog [role="group"], dialog [role="option"]',
    ),
  ].map((node) =>
    node.getAttribute("role") === "group"
      ? `# ${node.firstElementChild?.textContent}`
      : (node.querySelector("bdi")?.textContent ?? ""),
  );
}

describe("the Search row", () => {
  it("is shown, under Places and after the commands, for text long enough to search", async () => {
    const mounted = await mapWith();

    await openAndType(mounted, "open");

    await vi.waitFor(() =>
      expect(listing(mounted.element)).toEqual([
        "# Tools",
        "Open Settings",
        "# Places",
        "Search for open",
      ]),
    );
  });

  it("is not shown for one character, or for an empty field", async () => {
    const mounted = await mapWith();

    const field = await openAndType(mounted, "o");
    await vi.waitFor(() =>
      expect(listing(mounted.element)).not.toContain("Search for o"),
    );
    field.value = "";
    field.dispatchEvent(new Event("input", { bubbles: true }));

    await vi.waitFor(() =>
      expect(listing(mounted.element).join()).not.toContain("Search for"),
    );
  });

  it("names the trimmed text", async () => {
    const mounted = await mapWith();

    await openAndType(mounted, "  Paris  ");

    await vi.waitFor(() =>
      expect(listing(mounted.element)).toEqual([
        "# Places",
        "Search for Paris",
      ]),
    );
  });

  it("is not shown without the search tool, even when a provider is given", async () => {
    const mounted = await mapWith({ tools: ["settings"] });

    await openAndType(mounted, "paris");

    await vi.waitFor(() =>
      expect(
        mounted.element.querySelector('[data-testid="palette-empty"]'),
      ).not.toBeNull(),
    );
    expect(listing(mounted.element)).toEqual([]);
  });

  it("comes first, and its group first, when the text reads as coordinates", async () => {
    const mounted = await mapWith();
    mounted.handle.registerCommands(() => [
      {
        id: "home",
        title: "Home 33 9 18 4",
        group: GROUP,
        run: () => undefined,
      },
    ]);

    await openAndType(mounted, "-33.9, 18.4");

    await vi.waitFor(() =>
      expect(listing(mounted.element)).toEqual([
        "# Places",
        "Search for -33.9, 18.4",
        "# Mine",
        "Home 33 9 18 4",
      ]),
    );
    expect(
      paletteInput(mounted.element)?.getAttribute("aria-activedescendant"),
    ).toBe(
      mounted.element
        .querySelector('dialog [role="option"]')
        ?.getAttribute("id"),
    );
  });

  it("is the active row when no command has every word in its title", async () => {
    const mounted = await mapWith();

    await openAndType(mounted, "tools");
    await vi.waitFor(() =>
      expect(listing(mounted.element).at(-1)).toBe("Search for tools"),
    );

    const active = mounted.element.querySelector(
      'dialog [role="option"][aria-selected="true"]',
    );
    expect(active?.textContent).toContain("Search for tools");
  });

  it("gives way to a tool whose own name is typed, so Enter opens it", async () => {
    const mounted = await mapWith({
      tools: ["search", "directions", "settings"],
      services: { routing: new FakeRoutingProvider() },
    });
    const directions = await button(mounted.element, "Directions");

    const field = await openAndType(mounted, "directions");
    await vi.waitFor(() =>
      expect(
        mounted.element.querySelector(
          'dialog [role="option"][aria-selected="true"]',
        )?.textContent,
      ).toContain("Open Directions"),
    );
    enter(field);

    await vi.waitFor(() =>
      expect(directions.getAttribute("aria-expanded")).toBe("true"),
    );
    expect(mounted.search.searchCalls).toHaveLength(0);
  });

  it("names the field for places too only with the search tool", async () => {
    const withSearch = await mapWith();
    withSearch.handle.openCommandPalette();
    const field = await find(() => paletteInput(withSearch.element));
    expect(field.getAttribute("aria-label")).toBe("Find a place or a command");
    expect(field.placeholder).toBe("Find a place or a command");

    const without = await mapWith({ tools: ["settings"] });
    without.handle.openCommandPalette();
    const plain = await find(() => paletteInput(without.element));
    expect(plain.getAttribute("aria-label")).toBe("Find a command");
    expect(plain.placeholder).toBe("Find a command");
  });

  it("is shown for exactly two characters", async () => {
    const mounted = await mapWith();

    await openAndType(mounted, "Be");

    await vi.waitFor(() =>
      expect(listing(mounted.element)).toContain("Search for Be"),
    );
  });

  it("is not the active row when a command's title starts with the text", async () => {
    const mounted = await mapWith();

    await openAndType(mounted, "open");

    await vi.waitFor(() =>
      expect(
        mounted.element.querySelector(
          'dialog [role="option"][aria-selected="true"]',
        )?.textContent,
      ).toContain("Open Settings"),
    );
  });

  it("counts only the commands in what the palette says it found", async () => {
    const mounted = await mapWith();
    await openAndType(mounted, "open");
    await vi.waitFor(() => expect(listing(mounted.element)).toHaveLength(4));

    await vi.waitFor(
      () =>
        expect(
          mounted.element.querySelector(
            'dialog [data-testid="live-region-polite"]',
          )?.textContent,
        ).toBe("1 result"),
      { timeout: 3000 },
    );
  });

  it("says no command matches, and that places can be searched, for a query only the Search row answers", async () => {
    const mounted = await mapWith();
    await openAndType(mounted, "zzzz");
    await vi.waitFor(() =>
      expect(listing(mounted.element)).toContain("Search for zzzz"),
    );
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(
      mounted.element.querySelector('[data-testid="palette-empty"]'),
    ).toBeNull();

    await vi.waitFor(
      () =>
        expect(
          mounted.element.querySelector(
            'dialog [data-testid="live-region-polite"]',
          )?.textContent,
        ).toBe("No commands match. You can search for places."),
      { timeout: 3000 },
    );
  });
});

describe("choosing the Search row", () => {
  it("closes the palette, puts the text in the box and searches for it once", async () => {
    const mounted = await mapWith();
    mounted.search.setResults("Ben", [PLACE, { ...PLACE, id: "ben2" }]);
    const field = await openAndType(mounted, "Ben");
    await vi.waitFor(() =>
      expect(listing(mounted.element)).toContain("Search for Ben"),
    );
    enter(field);

    const dialog = mounted.element.querySelector("dialog") as HTMLDialogElement;
    await vi.waitFor(() => expect(dialog.open).toBe(false));
    const pill = await find(() => pillInput(mounted.element));
    await vi.waitFor(() => expect(pill.value).toBe("Ben"));
    expect(document.activeElement).toBe(pill);
    await vi.waitFor(() => expect(mounted.search.searchCalls).toHaveLength(1));
    expect(mounted.search.searchCalls[0]?.query).toBe("Ben");
    // Several places, so the box shows them.
    await vi.waitFor(() =>
      expect(
        mounted.element.querySelectorAll(
          '[data-testid="location-search-option"]',
        ),
      ).toHaveLength(2),
    );
  });

  it("goes straight to the place when the search finds one", async () => {
    const mounted = await mapWith();
    mounted.search.setResults("Ben", [PLACE]);
    const field = await openAndType(mounted, "Ben");
    await vi.waitFor(() =>
      expect(listing(mounted.element)).toContain("Search for Ben"),
    );
    enter(field);

    await vi.waitFor(() =>
      expect(mounted.handle.getView().center).toEqual(PLACE.center),
    );
    expect(
      mounted.element.querySelectorAll(
        '[data-testid="location-search-option"]',
      ),
    ).toHaveLength(0);
  });

  it("answers a coordinate pair at once, without asking the provider", async () => {
    const mounted = await mapWith();
    const field = await openAndType(mounted, "-26.2041, 28.0473");
    await vi.waitFor(() => expect(listing(mounted.element)).toHaveLength(2));

    enter(field);

    await vi.waitFor(() =>
      expect(mounted.handle.getView().center).toEqual({
        lat: -26.2041,
        lng: 28.0473,
      }),
    );
    expect(mounted.search.searchCalls).toHaveLength(0);
  });

  it("is taken by the box even when a sheet that makes the rest inert is open", async () => {
    const mounted = await mapWith();
    mounted.search.setResults("Ben", [PLACE]);
    (await button(mounted.element, "Settings")).click();
    (await button(mounted.element, "Resize panel")).click();
    const map = await find(() =>
      mounted.element.querySelector("[data-map-host]"),
    );
    await vi.waitFor(() => expect(map.closest("[inert]")).not.toBeNull());
    const field = await openAndType(mounted, "Ben");
    await vi.waitFor(() =>
      expect(listing(mounted.element)).toContain("Search for Ben"),
    );
    enter(field);

    await vi.waitFor(() =>
      expect(mounted.handle.getView().center).toEqual(PLACE.center),
    );
    const pill = pillInput(mounted.element) as HTMLInputElement;
    expect(pill.closest("[inert]")).toBeNull();
    expect(document.activeElement).toBe(pill);
  });

  it("does not ask for suggestions for the text it hands over", async () => {
    const mounted = await mapWith();
    mounted.suggestions.setDefaultResults([PLACE]);
    mounted.search.setResults("Ben", [PLACE, { ...PLACE, id: "ben2" }]);
    const field = await openAndType(mounted, "Ben");
    await vi.waitFor(() =>
      expect(listing(mounted.element)).toContain("Search for Ben"),
    );
    enter(field);
    await vi.waitFor(() => expect(mounted.search.searchCalls).toHaveLength(1));
    // Longer than the suggestions' own delay.
    await new Promise((resolve) => setTimeout(resolve, 1000));

    expect(mounted.suggestions.suggestCalls).toHaveLength(0);
  });

  it("can be chosen twice for the same text, which searches again", async () => {
    const mounted = await mapWith();
    mounted.search.setResults("Ben", [PLACE, { ...PLACE, id: "ben2" }]);
    for (let round = 1; round <= 2; round += 1) {
      const field = await openAndType(mounted, "Ben");
      await vi.waitFor(() =>
        expect(listing(mounted.element)).toContain("Search for Ben"),
      );
      enter(field);
      await vi.waitFor(() =>
        expect(mounted.search.searchCalls).toHaveLength(round),
      );
    }
  });
});

describe("what typing in the palette sends", () => {
  /** Every network request the page can make, counted. */
  function spiesOn(
    mounted: Mounted,
    providers: {
      readonly source: FakeLayerSource;
      readonly location: FakeLocationProvider;
      readonly routing: FakeRoutingProvider;
    },
  ) {
    return {
      /** The one request the Search row is for, once it is chosen. */
      search: vi.spyOn(mounted.search, "search"),
      /** Every other way a request can leave the page. */
      others: [
        vi.spyOn(globalThis, "fetch"),
        vi.spyOn(mounted.search, "reverse"),
        vi.spyOn(mounted.suggestions, "suggest"),
        vi.spyOn(providers.source, "load"),
        vi.spyOn(providers.location, "locate"),
        vi.spyOn(providers.routing, "route"),
      ],
    };
  }

  it("is nothing until the Search row is chosen, and then only the box's own search", async () => {
    const source = new FakeLayerSource();
    const location = new FakeLocationProvider();
    const routing = new FakeRoutingProvider();
    const mounted = await mapWith({
      tools: ["search", "layers", "directions", "locate", "settings"],
      layers: [SAMPLE_TILE_LAYER],
      services: { layerSource: source, location, routing },
    });
    mounted.search.setResults("Ben Nevis", [PLACE, { ...PLACE, id: "ben2" }]);
    const spies = spiesOn(mounted, { source, location, routing });

    const field = await openAndType(mounted, "B");
    for (const text of ["Be", "Ben", "Ben ", "Ben N", "Ben Nevis"]) {
      field.value = text;
      field.dispatchEvent(new Event("input", { bubbles: true }));
    }
    await vi.waitFor(() =>
      expect(listing(mounted.element)).toContain("Search for Ben Nevis"),
    );
    // Longer than the palette's announcement delay and the suggestions' own.
    await new Promise((resolve) => setTimeout(resolve, 1000));

    expect(spies.search).not.toHaveBeenCalled();
    for (const spy of spies.others) {
      expect(spy).not.toHaveBeenCalled();
    }

    enter(field);

    await vi.waitFor(() => expect(spies.search).toHaveBeenCalledTimes(1));
    expect(spies.search.mock.calls[0]?.[0]).toBe("Ben Nevis");
    for (const spy of spies.others) {
      expect(spy).not.toHaveBeenCalled();
    }
  });
});
