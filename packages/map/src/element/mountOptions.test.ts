// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  FakeDevicePreferences,
  FakeLayerSource,
  FakeRoutingProvider,
  type LayerFeature,
  type LayersLoadContext,
  type MapFeatureClick,
  SAMPLE_FEED_LAYER,
  SAMPLE_TILE_LAYER,
  type Services,
  samplePoint,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  type Harness,
  harness,
  mount,
  mountOn,
  remember,
} from "./elementTestHarness";
import { MapCairnError } from "./MapCairnError";

afterEach(destroyMounted);

const FEATURE: LayerFeature = samplePoint("a", { value: 3, kind: "keep" });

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

/** Picks a language in Settings' Language select, as a person does. */
async function chooseInSettings(
  element: HTMLElement,
  tag: string,
): Promise<void> {
  const select = await vi.waitFor(() => {
    const found = element.querySelector<HTMLSelectElement>(
      '[data-testid="language-select"]',
    );
    expect(found).not.toBeNull();
    return found as HTMLSelectElement;
  });
  select.value = tag;
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

describe("layers", () => {
  it("are listed off, turn on and are drawn, and turn off and are taken away", async () => {
    const tools = harness();
    const element = container();
    await drawn(
      mountOn(element, tools, {
        tools: ["layers"],
        layers: [SAMPLE_TILE_LAYER],
      }),
    );
    await openMapOptions(element);
    const toggle = await layerSwitch(element, SAMPLE_TILE_LAYER.id);
    expect(toggle).not.toBeChecked();
    expect(tools.adapters[0]?.drawnLayers()).toEqual([]);
    toggle.click();
    await vi.waitFor(() =>
      expect(tools.adapters[0]?.drawnLayers().map(({ id }) => id)).toContain(
        SAMPLE_TILE_LAYER.id,
      ),
    );
    await vi.waitFor(() => expect(toggle).toBeChecked());
    toggle.click();
    await vi.waitFor(() =>
      expect(tools.adapters[0]?.drawnLayers()).toEqual([]),
    );
  });

  it("load from a function the page wrote", async () => {
    const element = container();
    const load = vi.fn(() => Promise.resolve([SAMPLE_TILE_LAYER]));
    await drawn(
      mountOn(element, harness(), { tools: ["layers"], layers: load }),
    );
    await openMapOptions(element);
    await layerSwitch(element, SAMPLE_TILE_LAYER.id);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("give the function a context with a signal that fires when the map is destroyed", async () => {
    const element = container();
    let signal: AbortSignal | undefined;
    const load = vi.fn((context: LayersLoadContext) => {
      signal = context.signal;
      return Promise.resolve([SAMPLE_TILE_LAYER]);
    });
    const handle = mountOn(element, harness(), {
      tools: ["layers"],
      layers: load,
    });
    await drawn(handle);
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal?.aborted).toBe(false);
    handle.destroy();
    expect(signal?.aborted).toBe(true);
  });

  it("report a definition a function returned that is not valid, through the error event, and show the rest", async () => {
    const element = container();
    const broken = { ...SAMPLE_TILE_LAYER, id: "broken", name: 3 };
    const handle = mountOn(element, harness(), {
      tools: ["layers"],
      layers: () => Promise.resolve([SAMPLE_TILE_LAYER, broken as never]),
    });
    const errors: unknown[] = [];
    handle.on("error", (error) => errors.push(error));
    await drawn(handle);
    await openMapOptions(element);
    await layerSwitch(element, SAMPLE_TILE_LAYER.id);
    await vi.waitFor(() => expect(errors).toHaveLength(1));
    expect(errors[0]).toBeInstanceOf(MapCairnError);
    expect((errors[0] as MapCairnError).message).toContain(
      '"broken" was left out',
    );
  });

  it("report a loaded layer that needs a layer source the page did not write", async () => {
    const element = container();
    const handle = mountOn(element, harness(), {
      tools: ["layers"],
      layers: () => Promise.resolve([SAMPLE_FEED_LAYER]),
    });
    const errors: MapCairnError[] = [];
    handle.on("error", (error) => errors.push(error as MapCairnError));
    await drawn(handle);
    await openMapOptions(element);
    await vi.waitFor(() => expect(errors).toHaveLength(1));
    expect(errors[0]?.message).toContain("services.layerSource");
  });

  it("refuse a definition that is not valid, naming it, and leave the element free", () => {
    const element = container();
    const broken = { ...SAMPLE_TILE_LAYER, id: "broken", name: 3 } as never;
    expect(() =>
      mountOn(element, harness(), { tools: ["layers"], layers: [broken] }),
    ).toThrow(/broken: /);
    expect(element.hasAttribute("data-mapcairn")).toBe(false);
  });

  it("report a tap on a feature as a featureClick event, and not while drawing", async () => {
    const source = sourceWithFeatures();
    const tools = harness();
    const element = container();
    const handle = mountOn(element, tools, {
      tools: ["layers", "draw"],
      layers: [SAMPLE_FEED_LAYER],
      services: { layerSource: source },
    });
    const taps: MapFeatureClick[] = [];
    handle.on("featureClick", (tap) => taps.push(tap));
    await drawn(handle);
    await openMapOptions(element);
    (await layerSwitch(element, SAMPLE_FEED_LAYER.id)).click();
    await vi.waitFor(() =>
      expect(tools.adapters[0]?.drawnLayers()).toEqual([
        { id: SAMPLE_FEED_LAYER.id, kind: "features", count: 1 },
      ]),
    );
    tools.adapters[0]?.simulateFeatureClick(SAMPLE_FEED_LAYER.id, FEATURE.id);
    expect(taps).toEqual([
      expect.objectContaining({
        layerId: SAMPLE_FEED_LAYER.id,
        featureId: FEATURE.id,
      }),
    ]);
    (await button(element, "Draw")).click();
    await vi.waitFor(() =>
      expect(
        element.querySelector('[data-testid="draw-toolbar"]'),
      ).not.toBeNull(),
    );
    tools.adapters[0]?.simulateFeatureClick(SAMPLE_FEED_LAYER.id, FEATURE.id);
    expect(taps).toHaveLength(1);
  });
});

describe("languages", () => {
  const AFRIKAANS = {
    tag: "af",
    label: "Afrikaans",
    messages: {
      "chrome.bar.layers": "Kaartopsies",
      "app.sheetTitle.settings": "Instellings",
    },
  } as const;

  it("start on the language named, and read in English what the page left out", async () => {
    const element = container();
    await drawn(
      mountOn(element, harness(), {
        tools: ["layers", "settings"],
        languages: [AFRIKAANS],
        language: "af",
      }),
    );
    await button(element, "Kaartopsies");
    await button(element, "Settings");
  });

  it("name the language the browser's languages resolve to on the Automatic choice", async () => {
    const element = container();
    const tools: Harness = {
      adapters: [],
      dependencies: {
        ...harness().dependencies,
        decorateServices: (services) => ({
          ...services,
          preferences: new FakeDevicePreferences({ languages: ["af"] }),
        }),
      },
    };
    await drawn(
      mountOn(element, tools, { tools: ["settings"], languages: [AFRIKAANS] }),
    );
    (await button(element, "Settings")).click();

    const select = await vi.waitFor(() => {
      const found = element.querySelector<HTMLSelectElement>(
        '[data-testid="language-select"]',
      );
      expect(found).not.toBeNull();
      return found as HTMLSelectElement;
    });
    expect(select.options[0]?.textContent).toBe("Afrikaans (auto)");
  });

  it("switch from the language control in Settings, and back", async () => {
    const element = container();
    await drawn(
      mountOn(element, harness(), {
        tools: ["layers", "settings"],
        languages: [AFRIKAANS],
        language: "en-US",
      }),
    );
    (await button(element, "Settings")).click();
    await chooseInSettings(element, "af");
    await button(element, "Kaartopsies");
  });

  it("refuse a language that is not offered, naming the fix", () => {
    expect(() =>
      mountOn(container(), harness(), {
        languages: [AFRIKAANS],
        language: "fr",
      }),
    ).toThrow(
      'language "fr" is not offered. Use one of: en-US, af, or add it to languages.',
    );
  });
});

describe("a map with every tool", () => {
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

  it("keeps two maps' tools apart", async () => {
    const tools = harness();
    const first = container();
    const second = container();
    const one = mountOn(first, tools, { tools: ["layers"], label: "One" });
    const two = mountOn(second, tools, { tools: ["draw"], label: "Two" });
    await drawn(one);
    await drawn(two);
    await button(first, "Layers");
    expect(first.querySelector('button[aria-label="Draw"]')).toBeNull();
    await button(second, "Draw");
    expect(second.querySelector('[data-focus-target="layers"]')).toBeNull();
    (await button(first, "Layers")).click();
    await vi.waitFor(() =>
      expect(
        first.querySelector('[data-testid="sheet-content"]'),
      ).not.toBeNull(),
    );
    expect(second.querySelector('[data-testid="sheet-content"]')).toBeNull();
    const ids = [...document.querySelectorAll("[id]")].map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("leaves nothing behind when it is destroyed with the sheet open", async () => {
    vi.useFakeTimers();
    try {
      const tools = harness();
      const element = container();
      const handle = mountOn(
        element,
        tools,
        everything(sourceWithFeatures()) as never,
      );
      await vi.advanceTimersByTimeAsync(0);
      (await button(element, "Layers")).click();
      await vi.advanceTimersByTimeAsync(0);
      handle.destroy();
      await vi.advanceTimersByTimeAsync(0);
      expect(element.childNodes).toHaveLength(0);
      expect(element.hasAttribute("data-mapcairn")).toBe(false);
      expect(vi.getTimerCount()).toBe(0);
      expect(
        document.querySelectorAll('[role="status"], [role="search"]'),
      ).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("two maps with their own languages and layers", () => {
  const ENGLISH_AND_AFRIKAANS = {
    tag: "af",
    label: "Afrikaans",
    messages: { "chrome.bar.layers": "Kaartopsies" },
  } as const;
  const ENGLISH_AND_FRENCH = {
    tag: "fr",
    label: "Français",
    messages: { "chrome.bar.layers": "Options de la carte" },
  } as const;
  const OTHER_TILES = { ...SAMPLE_TILE_LAYER, id: "other-tiles" };

  it("each speak their own language", async () => {
    const tools = harness();
    const first = container();
    const second = container();
    await drawn(
      mountOn(first, tools, {
        tools: ["layers"],
        languages: [ENGLISH_AND_AFRIKAANS],
        language: "af",
        label: "One",
      }),
    );
    await drawn(
      mountOn(second, tools, {
        tools: ["layers"],
        languages: [ENGLISH_AND_FRENCH],
        language: "fr",
        label: "Two",
      }),
    );
    await button(first, "Kaartopsies");
    await button(second, "Options de la carte");
    expect(
      first.querySelector('button[aria-label="Options de la carte"]'),
    ).toBeNull();
    expect(second.querySelector('button[aria-label="Kaartopsies"]')).toBeNull();
    expect(first.getAttribute("lang")).toBe("af");
    expect(second.getAttribute("lang")).toBe("fr");
  });

  it("each list their own layers", async () => {
    const tools = harness();
    const first = container();
    const second = container();
    await drawn(
      mountOn(first, tools, {
        tools: ["layers"],
        layers: [SAMPLE_TILE_LAYER],
        label: "One",
      }),
    );
    await drawn(
      mountOn(second, tools, {
        tools: ["layers"],
        layers: [OTHER_TILES],
        label: "Two",
      }),
    );
    (await button(first, "Layers")).click();
    (await button(second, "Layers")).click();
    await layerSwitch(first, SAMPLE_TILE_LAYER.id);
    await layerSwitch(second, OTHER_TILES.id);
    expect(
      first.querySelector(`[data-testid="layer-${OTHER_TILES.id}"]`),
    ).toBeNull();
    expect(
      second.querySelector(`[data-testid="layer-${SAMPLE_TILE_LAYER.id}"]`),
    ).toBeNull();
  });
});

describe("the layers function", () => {
  it("is not asked again once the map is destroyed", async () => {
    let catalog: Services["layers"] | undefined;
    const load = vi.fn(() => Promise.resolve([SAMPLE_FEED_LAYER]));
    const tools = harness();
    const element = container();
    const handle = remember(
      mount(
        element,
        { tools: ["layers"], layers: load },
        {
          ...tools.dependencies,
          decorateServices: (services: Services) => {
            catalog = services.layers;
            return services;
          },
        },
      ),
    );
    const errors: unknown[] = [];
    handle.on("error", (error) => errors.push(error));
    await drawn(handle);
    await openMapOptions(element);
    await vi.waitFor(() => expect(errors).toHaveLength(1));
    expect(load).toHaveBeenCalledTimes(1);
    handle.destroy();
    await catalog?.refresh();
    await Promise.resolve();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("reports a failure to load through the error event, and shows the layers section as failed", async () => {
    const element = container();
    const handle = mountOn(element, harness(), {
      tools: ["layers"],
      layers: () => Promise.reject(new Error("offline")),
    });
    const errors: MapCairnError[] = [];
    handle.on("error", (error) => errors.push(error as MapCairnError));
    await drawn(handle);
    await openMapOptions(element);
    await vi.waitFor(() => expect(errors).toHaveLength(1));
    expect(errors[0]?.kind).toBe("layers-unavailable");
    expect(errors[0]?.message).toContain("(offline)");
  });
});

describe("lang and dir on the map's element", () => {
  const ARABIC = {
    tag: "ar",
    label: "العربية",
    direction: "rtl",
    messages: { "chrome.bar.layers": "خيارات الخريطة" },
  } as const;
  const AFRIKAANS = {
    tag: "af",
    label: "Afrikaans",
    messages: { "chrome.bar.layers": "Kaartopsies" },
  } as const;

  it("are English and left to right, with no languages", async () => {
    const element = container();
    await drawn(mountOn(element, harness()));
    await vi.waitFor(() => expect(element.getAttribute("lang")).toBe("en-US"));
    expect(element.getAttribute("dir")).toBe("ltr");
  });

  it("follow the language the map starts on, with the direction the page gave it", async () => {
    const element = container();
    await drawn(
      mountOn(element, harness(), {
        tools: ["layers"],
        languages: [ARABIC],
        language: "ar",
      }),
    );
    await vi.waitFor(() => expect(element.getAttribute("lang")).toBe("ar"));
    expect(element.getAttribute("dir")).toBe("rtl");
  });

  it("follow a switch made in Settings", async () => {
    const element = container();
    await drawn(
      mountOn(element, harness(), {
        tools: ["settings"],
        languages: [ARABIC, AFRIKAANS],
        language: "af",
      }),
    );
    await vi.waitFor(() => expect(element.getAttribute("lang")).toBe("af"));
    expect(element.getAttribute("dir")).toBe("ltr");
    (await button(element, "Settings")).click();
    await chooseInSettings(element, "ar");
    await vi.waitFor(() => expect(element.getAttribute("lang")).toBe("ar"));
    expect(element.getAttribute("dir")).toBe("rtl");
  });

  it("leave a dir the page set alone, and put lang back as it was, when the map is destroyed", async () => {
    const element = container();
    element.setAttribute("dir", "rtl");
    element.setAttribute("lang", "fr");
    const handle = mountOn(element, harness());
    await drawn(handle);
    await vi.waitFor(() => expect(element.getAttribute("lang")).toBe("en-US"));
    expect(element.getAttribute("dir")).toBe("rtl");
    handle.destroy();
    expect(element.getAttribute("dir")).toBe("rtl");
    expect(element.getAttribute("lang")).toBe("fr");
  });

  it("remove what the map wrote when it is destroyed", async () => {
    const element = container();
    const handle = mountOn(element, harness());
    await drawn(handle);
    await vi.waitFor(() => expect(element.getAttribute("dir")).toBe("ltr"));
    handle.destroy();
    expect(element.hasAttribute("lang")).toBe(false);
    expect(element.hasAttribute("dir")).toBe(false);
  });
});

describe("text a layer carries itself", () => {
  it("is shown as written, whatever the language: languages translate the interface only", async () => {
    const hostKeyed = {
      ...SAMPLE_TILE_LAYER,
      id: "host-keyed",
      name: { key: "my.layer.name", text: "My layer" },
    };
    const element = container();
    await drawn(
      mountOn(element, harness(), {
        tools: ["layers"],
        layers: [hostKeyed as never],
        languages: [
          {
            tag: "af",
            label: "Afrikaans",
            messages: { "chrome.bar.layers": "Kaartopsies" },
          },
        ],
        language: "af",
      }),
    );
    (await button(element, "Kaartopsies")).click();
    await vi.waitFor(() => expect(element.textContent).toContain("My layer"));
  });
});

describe("the id of the map region", () => {
  it("is the one a page gave, on the map region and nowhere else", async () => {
    const element = container();
    await drawn(mountOn(element, harness(), { regionId: "depots-map" }));
    const region = document.getElementById("depots-map");
    expect(region?.hasAttribute("data-map-host")).toBe(true);
    expect(region?.tagName).toBe("SECTION");
    expect(element.querySelectorAll("#depots-map")).toHaveLength(1);
  });

  it("leaves the ids that link parts of the interface to the map's own prefix", async () => {
    const element = container();
    await drawn(
      mountOn(element, harness(), {
        regionId: "depots-map",
        tools: ["search"],
      }),
    );
    const others = [...element.querySelectorAll("[id]")].filter(
      (node) => node.id !== "depots-map",
    );
    expect(others.length).toBeGreaterThan(0);
    for (const node of others) {
      expect(node.id).toMatch(/^_?mc\d+[a-z0-9]*-/);
    }
  });

  it("gives the region no id when none was given", async () => {
    const element = container();
    await drawn(mountOn(element, harness()));
    expect(element.querySelector("[data-map-host]")?.id).toBe("");
  });

  it.each([
    ["has a space", "two words"],
    ["is empty", ""],
    ["is not text", 7],
  ])("refuses an id that %s, naming the option", (_why, regionId) => {
    expect(() =>
      mountOn(container(), harness(), { regionId: regionId as string }),
    ).toThrow(MapCairnError);
    expect(() =>
      mountOn(container(), harness(), { regionId: regionId as string }),
    ).toThrow(/regionId/);
  });
});

describe("the main landmark", () => {
  it("wraps the map region in main when the page asks, and only then", async () => {
    const element = container();
    await drawn(mountOn(element, harness(), { mainLandmark: true }));
    const main = element.querySelector("main");
    expect(main).not.toBeNull();
    expect(main?.querySelector("[data-map-host]")).not.toBeNull();
  });

  it("draws none when the page says no", async () => {
    const element = container();
    await drawn(mountOn(element, harness(), { mainLandmark: false }));
    expect(element.querySelector("main")).toBeNull();
  });

  it("refuses a value that is not true or false", () => {
    expect(() =>
      mountOn(container(), harness(), { mainLandmark: "yes" as never }),
    ).toThrow(MapCairnError);
    expect(() =>
      mountOn(container(), harness(), { mainLandmark: "yes" as never }),
    ).toThrow(/mainLandmark must be true or false/);
  });
});
