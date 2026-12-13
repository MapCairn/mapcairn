// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * What the bundle's own defaults add to the map `@mapcairn/map` draws: its
 * services and stand-ins, its theme source, its file saver and what they let
 * go of when a map is destroyed.
 */
import {
  createMemoryFeatureSelection,
  FakeLayerSource,
  FakeLocationProvider,
  type FakeMapAdapter,
  FakeRoutingProvider,
  FakeSearchProvider,
  type LayerFeature,
  SAMPLE_FEED_LAYER,
  SAMPLE_TILE_LAYER,
  type Services,
  samplePoint,
} from "@mapcairn/core";
import { defineMapCairnElementWith } from "@mapcairn/map";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { bundleDefaults } from "./services";
import {
  button,
  container,
  destroyMounted,
  drawn,
  findButton,
  harness,
  mount,
  mountOn,
  remember,
} from "./testSupport";

afterEach(destroyMounted);

/** The most the first load of the interface, compiled as it is asked for, may take on a busy machine. */
const FIRST_LOAD_TIMEOUT_MS = 30_000;

// Only the first map here waits for the code that is fetched apart, so one is
// drawn outside any test's own limit.
beforeAll(async () => {
  const element = container();
  const handle = mountOn(element, harness());
  await drawn(handle);
  await button(element, "Zoom in");
  destroyMounted();
}, FIRST_LOAD_TIMEOUT_MS);

const FEATURE: LayerFeature = samplePoint("a", { value: 3, kind: "keep" });
const SAVEABLE = { ...SAMPLE_FEED_LAYER, saveFeatures: true as const };

function sourceWithFeatures(): FakeLayerSource {
  const source = new FakeLayerSource();
  source.setFeatures(SAMPLE_FEED_LAYER.id, [FEATURE]);
  return source;
}

async function openMapOptions(element: HTMLElement): Promise<void> {
  (await button(element, "Layers")).click();
  await vi.waitFor(() =>
    expect(
      element.querySelector('[data-testid="sheet-content"]'),
    ).not.toBeNull(),
  );
}

function layerSwitch(element: HTMLElement, id: string): Promise<HTMLElement> {
  return vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>(
      `[data-testid="layer-${id}"] [role="switch"]`,
    );
    expect(found).not.toBeNull();
    return found as HTMLElement;
  });
}

const failing = (calls: string[]) => {
  return <T extends object>(name: string): T =>
    new Proxy({} as T, {
      get: (_target, property) => {
        calls.push(`${name}.${String(property)}`);
        return () => {
          throw new Error(`${name}.${String(property)} was called`);
        };
      },
    });
};

/** Records what is added to and removed from a target. */
function trackListeners() {
  const added: string[] = [];
  const removed: string[] = [];
  const track = (target: EventTarget, name: string) => {
    const add = target.addEventListener.bind(target);
    const remove = target.removeEventListener.bind(target);
    vi.spyOn(target, "addEventListener").mockImplementation(
      (
        type: string,
        listener: EventListenerOrEventListenerObject | null,
        options?: boolean | AddEventListenerOptions,
      ) => {
        added.push(`${name}:${type}`);
        add(type, listener, options);
      },
    );
    vi.spyOn(target, "removeEventListener").mockImplementation(
      (
        type: string,
        listener: EventListenerOrEventListenerObject | null,
        options?: boolean | AddEventListenerOptions,
      ) => {
        removed.push(`${name}:${type}`);
        remove(type, listener, options);
      },
    );
  };
  track(document, "document");
  track(window, "window");
  return {
    /** Fails for a kind of listener that was added and never removed. */
    expectAllRemoved() {
      // React DOM listens for `selectionchange` once for each document and
      // never lets go of it, whichever roots come and go. That is one listener
      // for the page, not one for each map, and nothing of this package's.
      const kept = new Set(["document:selectionchange"]);
      for (const entry of new Set(added)) {
        if (!kept.has(entry)) {
          expect(removed, entry).toContain(entry);
        }
      }
    },
  };
}

describe("a map on the bundle's defaults", () => {
  it("starts on a view of the world and writes the theme and the marker on its element only", async () => {
    const element = container();
    const handle = mountOn(element, harness());
    await drawn(handle);
    expect(handle.getView().zoom).toBeLessThan(4);
    expect(element.getAttribute("data-theme")).toBe("light");
    expect(element.hasAttribute("data-mapcairn")).toBe(true);
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it("removes the theme it wrote, with the rest, when it is destroyed", async () => {
    const element = container();
    element.className = "page-class";
    const handle = mountOn(element, harness());
    await drawn(handle);
    handle.destroy();
    expect(element.childNodes).toHaveLength(0);
    expect(element.hasAttribute("data-theme")).toBe(false);
    expect(element.hasAttribute("data-mapcairn")).toBe(false);
    expect(element.className).toBe("page-class");
  });

  it("switches the theme on its element", async () => {
    const element = container();
    const handle = mountOn(element, harness(), { theme: "light" });
    await drawn(handle);
    handle.update({ theme: "dark" });
    await vi.waitFor(() =>
      expect(element.getAttribute("data-theme")).toBe("dark"),
    );
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it("follows the device again when the element's theme attribute is removed", async () => {
    defineMapCairnElementWith(
      "test-bundle-theme",
      bundleDefaults(harness().dependencies.createMapAdapter),
    );
    const element = document.createElement("test-bundle-theme");
    element.getBoundingClientRect = () =>
      ({ height: 300, width: 400 }) as DOMRect;
    element.setAttribute("theme", "dark");
    document.body.append(element);
    await vi.waitFor(() =>
      expect(element.getAttribute("data-theme")).toBe("dark"),
    );
    element.removeAttribute("theme");
    // The device of the test's browser is light.
    await vi.waitFor(() =>
      expect(element.getAttribute("data-theme")).toBe("light"),
    );
    element.remove();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  it("leaves no listener on the document or the window, and no timer", async () => {
    const listeners = trackListeners();
    vi.useFakeTimers();
    try {
      const handle = mount(container(), {}, harness().dependencies);
      await vi.advanceTimersByTimeAsync(0);
      handle.destroy();
      await vi.advanceTimersByTimeAsync(0);
      listeners.expectAllRemoved();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("the services it builds", () => {
  it("hands every stand-in the interface never calls an object that fails on any call", async () => {
    const calls: string[] = [];
    const stand = failing(calls);
    const tools = harness();
    const handle = mount(
      container(),
      {},
      {
        ...tools.dependencies,
        decorateServices: (services: Services): Services => ({
          ...services,
          clipboard: stand("clipboard"),
          fileSaver: stand("fileSaver"),
          layerSource: stand("layerSource"),
          location: stand("location"),
          search: stand("search"),
        }),
      },
    );
    remember(handle);
    await drawn(handle);
    expect(calls).toEqual([]);
  });

  it("passes the page's own providers through", async () => {
    const search = { search: vi.fn() };
    const suggestions = { suggest: vi.fn() };
    let seen: Services | undefined;
    const tools = harness();
    const handle = mount(
      container(),
      {
        services: {
          search: search as never,
          suggestions: suggestions as never,
        },
      },
      {
        ...tools.dependencies,
        decorateServices: (services: Services) => {
          seen = services;
          return services;
        },
      },
    );
    remember(handle);
    await drawn(handle);
    expect(seen?.search).toBe(search);
    expect(seen?.suggestions).toBe(suggestions);
  });

  it("names every port it fills with a stand-in, so none is offered", () => {
    const { standIns } = bundleDefaults(
      harness().dependencies.createMapAdapter,
    );
    const named = (provided: Partial<Services>) =>
      [...(standIns?.(provided) ?? [])].sort();
    expect(named({})).toEqual([
      "clipboard",
      "layerSource",
      "location",
      "search",
      "url",
    ]);
    expect(
      named({
        search: new FakeSearchProvider(),
        location: new FakeLocationProvider(),
        layerSource: new FakeLayerSource(),
        routing: new FakeRoutingProvider(),
      }),
    ).toEqual(["clipboard", "url"]);
  });

  it("has no routing provider of its own, and passes the page's through", async () => {
    const seen: Services[] = [];
    const decorateServices = (services: Services) => {
      seen.push(services);
      return services;
    };
    const routing = new FakeRoutingProvider();
    for (const options of [{}, { services: { routing } }]) {
      await drawn(
        remember(
          mount(container(), options, {
            ...harness().dependencies,
            decorateServices,
          }),
        ),
      );
    }
    expect(seen[0] !== undefined && "routing" in seen[0]).toBe(false);
    expect(seen[1]?.routing).toBe(routing);
  });

  it("has no selection store of its own, and passes the page's through", async () => {
    const seen: Services[] = [];
    const decorateServices = (services: Services) => {
      seen.push(services);
      return services;
    };
    const selection = createMemoryFeatureSelection();
    for (const options of [{}, { services: { selection } }]) {
      await drawn(
        remember(
          mount(container(), options, {
            ...harness().dependencies,
            decorateServices,
          }),
        ),
      );
    }
    expect(seen[0] !== undefined && "selection" in seen[0]).toBe(false);
    expect(seen[1]?.selection).toBe(selection);
    // A store is not a stand-in: the interface offers selection with it.
    const { standIns } = bundleDefaults(
      harness().dependencies.createMapAdapter,
    );
    expect(standIns?.({ selection }).has("selection")).toBe(false);
  });

  it("takes the six providers a page may write, and nothing else a page's script slips in", async () => {
    const slipped = { writeText: vi.fn() };
    let seen: Services | undefined;
    const handle = mount(
      container(),
      { services: { clipboard: slipped } as never },
      {
        ...harness().dependencies,
        decorateServices: (services: Services) => {
          seen = services;
          return services;
        },
      },
    );
    remember(handle);
    await drawn(handle);
    expect(seen?.clipboard).toBeDefined();
    expect(seen?.clipboard).not.toBe(slipped);
  });
});

/** A `matchMedia` whose dark query the test flips, and whose listeners it can see. */
function stubColourScheme(initial: "light" | "dark") {
  let dark = initial === "dark";
  const lists: {
    query: string;
    added: EventListenerOrEventListenerObject[];
    removed: EventListenerOrEventListenerObject[];
    listeners: Set<EventListenerOrEventListenerObject>;
  }[] = [];
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) => {
    const entry = {
      query,
      added: [] as EventListenerOrEventListenerObject[],
      removed: [] as EventListenerOrEventListenerObject[],
      listeners: new Set<EventListenerOrEventListenerObject>(),
    };
    lists.push(entry);
    return {
      media: query,
      get matches() {
        return query.includes("dark") && dark;
      },
      addEventListener: (
        _type: string,
        listener: EventListenerOrEventListenerObject,
      ) => {
        entry.added.push(listener);
        entry.listeners.add(listener);
      },
      removeEventListener: (
        _type: string,
        listener: EventListenerOrEventListenerObject,
      ) => {
        entry.removed.push(listener);
        entry.listeners.delete(listener);
      },
    } as unknown as MediaQueryList;
  });
  return {
    lists,
    setDark(next: boolean) {
      dark = next;
      for (const entry of lists) {
        for (const listener of [...entry.listeners]) {
          (listener as EventListener)(new Event("change"));
        }
      }
    },
  };
}

describe("the theme", () => {
  it("follows the device's colour scheme by default, and its changes", async () => {
    const scheme = stubColourScheme("dark");
    const element = container();
    const handle = mountOn(element, harness());
    await drawn(handle);
    expect(element.getAttribute("data-theme")).toBe("dark");
    scheme.setDark(false);
    await vi.waitFor(() =>
      expect(element.getAttribute("data-theme")).toBe("light"),
    );
    scheme.setDark(true);
    await vi.waitFor(() =>
      expect(element.getAttribute("data-theme")).toBe("dark"),
    );
  });

  it("does not follow the device when the page chose a theme", async () => {
    const scheme = stubColourScheme("dark");
    const element = container();
    const handle = mountOn(element, harness(), { theme: "light" });
    await drawn(handle);
    scheme.setDark(true);
    expect(element.getAttribute("data-theme")).toBe("light");
  });

  it("stops listening for the device's colour scheme when the map is destroyed", async () => {
    const scheme = stubColourScheme("light");
    const handle = mountOn(container(), harness());
    await drawn(handle);
    const dark = scheme.lists.filter((entry) =>
      entry.query.includes("color-scheme"),
    );
    expect(dark.length).toBeGreaterThan(0);
    expect(dark.some((entry) => entry.added.length > 0)).toBe(true);
    handle.destroy();
    for (const entry of dark) {
      expect(entry.removed).toEqual(entry.added);
      expect(entry.listeners.size).toBe(0);
    }
  });

  it("is each map's own: one map's choice reaches no other", async () => {
    stubColourScheme("light");
    const first = container();
    const second = container();
    const a = mountOn(first, harness(), { theme: "light", label: "A" });
    await drawn(a);
    const b = mountOn(second, harness(), { theme: "dark", label: "B" });
    await drawn(b);
    expect(first.getAttribute("data-theme")).toBe("light");
    expect(second.getAttribute("data-theme")).toBe("dark");
    a.update({ theme: "dark" });
    await vi.waitFor(() =>
      expect(first.getAttribute("data-theme")).toBe("dark"),
    );
    b.update({ theme: "light" });
    await vi.waitFor(() =>
      expect(second.getAttribute("data-theme")).toBe("light"),
    );
    expect(first.getAttribute("data-theme")).toBe("dark");
  });
});

const ALL_TOOLS = [
  "search",
  "layers",
  "directions",
  "draw",
  "settings",
  "locate",
] as const;

const everything = (source: FakeLayerSource) => ({
  tools: ALL_TOOLS,
  layers: [SAMPLE_TILE_LAYER, SAMPLE_FEED_LAYER],
  services: {
    search: {
      search: () => Promise.resolve([]),
      reverse: () => Promise.resolve(null),
    },
    location: {
      locate: () => Promise.reject(new Error("no")),
      watch: () => () => {},
    },
    layerSource: source,
    routing: new FakeRoutingProvider(),
  },
});

function one(element: HTMLElement, testId: string): Promise<HTMLElement> {
  return vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>(
      `[data-testid="${testId}"]`,
    );
    expect(found, testId).not.toBeNull();
    return found as HTMLElement;
  });
}

/** Draws a point, and opens the shapes it can be saved or shared from. */
async function drawAndOpenShapes(
  element: HTMLElement,
  adapter: () => FakeMapAdapter | undefined,
): Promise<HTMLElement> {
  (await button(element, "Draw")).click();
  await one(element, "draw-toolbar");
  adapter()?.simulateClick({ lat: 5, lng: 5 });
  (await one(element, "draw-shapes")).click();
  return one(element, "sheet-section-shapes");
}

/** Asks for a route between two places. */
async function route(
  element: HTMLElement,
  adapter: () => FakeMapAdapter | undefined,
): Promise<void> {
  (await button(element, "Directions")).click();
  await one(element, "directions-panel");
  adapter()?.simulateClick({ lat: 1, lng: 1 });
  adapter()?.simulateClick({ lat: 1, lng: 2 });
  await vi.waitFor(() =>
    expect(
      element.querySelectorAll('[data-testid="directions-stop-row"]'),
    ).toHaveLength(2),
  );
  (await one(element, "directions-get-route")).click();
  await one(element, "directions-result");
}

async function useEveryTool(element: HTMLElement): Promise<void> {
  await openMapOptions(element);
  (await layerSwitch(element, SAMPLE_TILE_LAYER.id)).click();
  await vi.waitFor(() =>
    expect(
      element.querySelector(
        `[data-testid="layer-${SAMPLE_TILE_LAYER.id}"] [data-state="checked"]`,
      ),
    ).not.toBeNull(),
  );
  (await button(element, "Close")).click();
  (await button(element, "Settings")).click();
  await vi.waitFor(() =>
    expect(
      element.querySelector(
        '[data-testid="sheet-section-settings"], [data-testid="settings-privacy-note"]',
      ),
    ).not.toBeNull(),
  );
  (await button(element, "Draw")).click();
  await vi.waitFor(() =>
    expect(
      element.querySelector('[data-testid="draw-toolbar"]'),
    ).not.toBeNull(),
  );
  (await button(element, "Draw")).click();
  await vi.waitFor(() =>
    expect(element.querySelector('[data-testid="draw-toolbar"]')).toBeNull(),
  );
  (await button(element, "Locate me")).click();
  await vi.waitFor(() =>
    expect(
      [...element.querySelectorAll('[role="alert"]')]
        .map((node) => node.textContent)
        .join(" "),
    ).toContain("Location unavailable"),
  );
}

describe("a map with every tool on the bundle's defaults", () => {
  it("loads features through the page's layer source, and saves them through the package's own saver", async () => {
    const source = sourceWithFeatures();
    const tools = harness();
    const element = container();
    const clicks: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicks.push(this.download);
    });
    await drawn(
      mountOn(element, tools, {
        tools: ["layers"],
        layers: [SAVEABLE],
        services: { layerSource: source },
      }),
    );
    const createObjectURL = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:test/1");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    await openMapOptions(element);
    (await layerSwitch(element, SAVEABLE.id)).click();
    await vi.waitFor(() => expect(source.requests).toHaveLength(1));
    expect(source.requests[0]?.definition.id).toBe(SAVEABLE.id);
    expect(source.requests[0]?.url).toBe(
      "https://sample.test/feed/big_day.json",
    );
    const save = await vi.waitFor(() => {
      const found = element.querySelector<HTMLElement>(
        `[data-testid="layer-save-geojson-${SAVEABLE.id}"]`,
      );
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    save.click();
    await vi.waitFor(() => expect(clicks).toHaveLength(1));
    expect(clicks[0]).toMatch(/\.geojson$/);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const file = createObjectURL.mock.calls[0]?.[0] as Blob;
    expect(file.type).toBe("application/geo+json");
    expect(await file.text()).toContain('"a"');
  });

  it("calls no port the page did not give while the tools are drawn and used, with the page's providers absent", async () => {
    const calls: string[] = [];
    const stand = failing(calls);
    const tools = harness();
    const element = container();
    const handle = remember(
      mount(
        element,
        { tools: ALL_TOOLS, layers: [SAMPLE_TILE_LAYER] },
        {
          ...tools.dependencies,
          decorateServices: (services: Services): Services => ({
            ...services,
            clipboard: stand("clipboard"),
            fileOpener: stand("fileOpener"),
            fileSaver: stand("fileSaver"),
            layerSource: stand("layerSource"),
            location: stand("location"),
            search: stand("search"),
          }),
        },
      ),
    );
    await drawn(handle);
    await openMapOptions(element);
    (await layerSwitch(element, SAMPLE_TILE_LAYER.id)).click();
    (await button(element, "Close")).click();
    (await button(element, "Settings")).click();
    expect(element.querySelector('[role="search"]')).toBeNull();
    expect(findButton(element, "Locate me")).toBeNull();
    expect(findButton(element, "Directions")).toBeNull();
    const shapes = await drawAndOpenShapes(element, () => tools.adapters[0]);
    expect(shapes.querySelector('[data-testid="shapes-copy-link"]')).toBeNull();
    expect(calls).toEqual([]);
  });

  it("offers no Copy link, no import and no place search, which only stand-ins would answer", async () => {
    const tools = harness();
    const element = container();
    await drawn(
      mountOn(element, tools, {
        tools: ["draw", "directions"],
        services: { routing: new FakeRoutingProvider() },
      }),
    );
    const shapes = await drawAndOpenShapes(element, () => tools.adapters[0]);
    await one(element, "shapes-export-geojson");
    expect(shapes.querySelector('[data-testid="shapes-copy-link"]')).toBeNull();
    expect(shapes.querySelector('[data-testid="shapes-import"]')).toBeNull();
    expect(shapes.textContent).toContain("Nothing is uploaded.");
    expect(shapes.textContent).not.toContain("link");
    (await button(element, "Directions")).click();
    await one(element, "directions-get-route");
    expect(
      element.querySelector('[data-testid="directions-search-input"]'),
    ).toBeNull();
  });

  it("offers a place search in directions when the page gave a search provider, with no search tool", async () => {
    const search = {
      search: vi.fn(() => Promise.resolve([])),
      reverse: () => Promise.resolve(null),
    };
    const element = container();
    await drawn(
      mountOn(element, harness(), {
        tools: ["directions"],
        services: { routing: new FakeRoutingProvider(), search },
      }),
    );
    (await button(element, "Directions")).click();
    const input = (await one(
      element,
      "directions-search-input",
    )) as HTMLInputElement;
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set?.call(input, "Ben Nevis");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    const submit = await one(element, "directions-search-submit");
    await vi.waitFor(() =>
      expect(submit.getAttribute("aria-disabled")).toBeNull(),
    );
    submit.click();
    await vi.waitFor(() =>
      expect(search.search).toHaveBeenCalledWith(
        "Ben Nevis",
        expect.anything(),
      ),
    );
  });

  it("calls no port the tools do not use when the page's providers are given", async () => {
    const calls: string[] = [];
    const stand = failing(calls);
    const tools = harness();
    const element = container();
    const handle = remember(
      mount(element, everything(sourceWithFeatures()) as never, {
        ...tools.dependencies,
        decorateServices: (services: Services): Services => ({
          ...services,
          clipboard: stand("clipboard"),
          fileOpener: stand("fileOpener"),
          fileSaver: stand("fileSaver"),
        }),
      }),
    );
    await drawn(handle);
    await useEveryTool(element);
    await drawAndOpenShapes(element, () => tools.adapters[0]);
    await route(element, () => tools.adapters[0]);
    expect(calls).toEqual([]);
  });

  it("leaves no listener and no timer after every tool has been used and the map is destroyed", async () => {
    const listeners = trackListeners();
    const source = sourceWithFeatures();
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test/1");
    const revoke = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    vi.useFakeTimers();
    try {
      const element = container();
      const options = everything(source);
      const tools = harness();
      const handle = mountOn(element, tools, {
        ...options,
        layers: [SAVEABLE],
      } as never);
      await vi.advanceTimersByTimeAsync(0);
      (await button(element, "Layers")).click();
      await vi.advanceTimersByTimeAsync(0);
      (await layerSwitch(element, SAVEABLE.id)).click();
      // The layer's save button draws once it has loaded, which takes more
      // than one tick after its switch turns on.
      const save = await vi.waitFor(() => {
        const found = element.querySelector<HTMLElement>(
          `[data-testid="layer-save-geojson-${SAVEABLE.id}"]`,
        );
        expect(found).not.toBeNull();
        return found as HTMLElement;
      });
      save.click();
      await vi.advanceTimersByTimeAsync(0);
      (await button(element, "Draw")).click();
      await vi.advanceTimersByTimeAsync(0);
      tools.adapters[0]?.simulateClick({ lat: 5, lng: 5 });
      await vi.advanceTimersByTimeAsync(0);
      (await button(element, "Directions")).click();
      await vi.advanceTimersByTimeAsync(0);
      tools.adapters[0]?.simulateClick({ lat: 1, lng: 1 });
      await vi.advanceTimersByTimeAsync(0);
      handle.destroy();
      await vi.advanceTimersByTimeAsync(0);
      expect(revoke).toHaveBeenCalledWith("blob:test/1");
      listeners.expectAllRemoved();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
