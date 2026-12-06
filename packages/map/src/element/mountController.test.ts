// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceDetent,
  announcePinCleared,
  announcePinDropped,
  type BasemapDefinition,
  BUILT_IN_BASEMAP_CATALOGUE,
  createFakeServices,
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  emptyLayerCatalogue,
  FakeLayerCatalogue,
  type FakeMapAdapter,
  formatMessage,
  type LatLng,
  MemoryFeatureSelection,
  MemorySettingsStore,
  MemoryUrlState,
  SAMPLE_TILE_LAYER,
  type Services,
  serialiseUrlHash,
  type UrlStateValue,
  type ViewState,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineMapCairnElement } from "./defineMapCairnElement";
import {
  button,
  container,
  destroyMounted,
  drawn,
  type Harness,
  harness,
  mountOn,
} from "./elementTestHarness";
import type { MapCairnMapElement } from "./elementTypes";
import type { MapCairnOptions, MapHandle } from "./types";

afterEach(destroyMounted);

const LINKED: ViewState = {
  center: { lat: -26.2041, lng: 28.0473 },
  zoom: 12.35,
  bearing: 0,
};
const SAVED: ViewState = { center: { lat: 1, lng: 2 }, zoom: 3, bearing: 90 };
const PAGE: ViewState = { center: { lat: 5, lng: 6 }, zoom: 7, bearing: 0 };

/** The address and the settings a page's host keeps, handed to the map. */
function hostState() {
  return { url: new MemoryUrlState(), settings: new MemorySettingsStore() };
}

async function mountedOver(
  state: ReturnType<typeof hostState>,
  options: MapCairnOptions = {},
): Promise<{ element: HTMLElement; tools: Harness; handle: MapHandle }> {
  const tools = harness();
  const element = container();
  const handle = mountOn(
    element,
    {
      ...tools,
      dependencies: {
        ...tools.dependencies,
        decorateServices: (services: Services) => ({ ...services, ...state }),
      },
    },
    options,
  );
  await drawn(handle);
  return { element, tools, handle };
}

function find(element: HTMLElement, selector: string): Promise<HTMLElement> {
  return vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>(selector);
    expect(found, selector).not.toBeNull();
    return found as HTMLElement;
  });
}

function gone(element: HTMLElement, selector: string): Promise<void> {
  return vi.waitFor(() =>
    expect(element.querySelector(selector), selector).toBeNull(),
  );
}

function press(target: Element, key: string): void {
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
  );
}

const region = (element: HTMLElement) => find(element, "[data-map-host]");
const sheet = (element: HTMLElement) => find(element, '[data-chrome="sheet"]');
const MARKER = '[data-testid="pin-marker"]';
const TOOLBAR = '[data-testid="measure-toolbar"]';
const MEASURE = "Measure distance and area";

describe("where a mounted map starts", () => {
  it("is where the shared link says, over the saved view and the page's", async () => {
    const state = hostState();
    state.url.write({ view: LINKED, basemapId: "positron" });
    state.settings.set({ lastView: SAVED, basemapId: "liberty" });
    const { handle, tools } = await mountedOver(state, {
      view: PAGE,
      basemap: "dark",
    });
    expect(handle.getView()).toEqual(LINKED);
    expect(
      vi.mocked(tools.adapters[0]?.mount)?.mock.calls[0]?.[1],
    ).toMatchObject({ view: LINKED, basemap: { id: "positron" } });
  });

  it("is where it was last left, over the page's", async () => {
    const state = hostState();
    state.settings.set({ lastView: SAVED, basemapId: "liberty" });
    const { handle, tools } = await mountedOver(state, {
      view: PAGE,
      basemap: "dark",
    });
    expect(handle.getView()).toEqual(SAVED);
    expect(
      vi.mocked(tools.adapters[0]?.mount)?.mock.calls[0]?.[1],
    ).toMatchObject({ basemap: { id: "liberty" } });
  });

  it("takes a later change of basemap by the page over the saved choice", async () => {
    const state = hostState();
    state.settings.set({ basemapId: "liberty" });
    const { handle, tools } = await mountedOver(state);
    handle.update({ basemap: "dark" });
    await vi.waitFor(() =>
      expect(tools.adapters[0]?.setBasemap).toHaveBeenCalledWith(
        expect.objectContaining({ id: "dark" }),
      ),
    );
    expect(state.settings.get().basemapId).toBe("liberty");
  });
});

const elements: MapCairnMapElement[] = [];

/** An element of `map`'s own definition, not yet in the page. */
function hostElement(services: Services): MapCairnMapElement {
  defineMapCairnElement("test-redraw-map");
  const element = document.createElement(
    "test-redraw-map",
  ) as MapCairnMapElement;
  element.getBoundingClientRect = () =>
    ({ height: 300, width: 400 }) as DOMRect;
  element.services = services;
  elements.push(element);
  return element;
}

// Removed here, so a test that fails leaves no element behind either.
afterEach(async () => {
  for (const element of elements.splice(0)) {
    element.remove();
  }
  await new Promise((resolve) => setTimeout(resolve, 0));
});

describe("a view the page writes as the element draws the map again", () => {
  it("is where the redrawn map is, over what the map saved before", async () => {
    const services = createFakeServices({ layers: emptyLayerCatalogue });
    const element = hostElement(services);
    document.body.append(element);
    await vi.waitFor(() => expect(element.map).toBeDefined());
    await element.map?.ready;
    element.map?.setView(SAVED, { animate: false });
    await vi.waitFor(() => expect(services.url.read().view).toEqual(SAVED));
    const first = element.map;
    element.setAttribute("latitude", "42");
    element.setAttribute("label", "Moved");
    await vi.waitFor(() => expect(element.map).not.toBe(first));
    await vi.waitFor(() =>
      expect(element.map?.getView()).toEqual({
        ...SAVED,
        center: { ...SAVED.center, lat: 42 },
      }),
    );
  });
});

/** An address that holds every write back, as one that debounces does while the element redraws. */
class HeldUrlState extends MemoryUrlState {
  readonly #held: UrlStateValue;
  constructor(held: UrlStateValue) {
    super(held);
    this.#held = held;
  }
  override read(): UrlStateValue {
    return this.#held;
  }
}

describe("a new list of basemaps and an id only it has, written in one turn", () => {
  const [bright, other] = BUILT_IN_BASEMAP_CATALOGUE.basemaps as readonly [
    BasemapDefinition,
    BasemapDefinition,
  ];
  const own: BasemapDefinition = { ...other, id: "only-in-the-new-list" };
  type Give = (element: MapCairnMapElement) => void;
  const list: Give = (element) => {
    element.basemaps = [bright, own];
  };
  const id: Give = (element) => {
    element.setAttribute("basemap", own.id);
  };

  /** What the engine of a map draws: its last swap, or what it mounted with. */
  function drawnBy(adapter: FakeMapAdapter | undefined): string | undefined {
    const swapped = vi.mocked(adapter?.setBasemap)?.mock.calls.at(-1)?.[0];
    return (
      swapped?.id ?? vi.mocked(adapter?.mount)?.mock.calls[0]?.[1].basemap.id
    );
  }

  it.each([
    ["the list first", [list, id], new MemoryUrlState()],
    ["the id first", [id, list], new MemoryUrlState()],
    [
      "an address that holds its writes back",
      [list, id],
      new HeldUrlState({ view: SAVED, basemapId: bright.id }),
    ],
  ])("draws it on the new map, with %s", async (_name, steps, url) => {
    const tools = harness();
    const services = createFakeServices({
      layers: emptyLayerCatalogue,
      createMapAdapter: tools.dependencies.createMapAdapter,
      url,
    });
    const element = hostElement(services);
    element.basemaps = [bright, other];
    const errors = vi.fn();
    element.addEventListener("mapcairn-error", errors);
    document.body.append(element);
    await vi.waitFor(() => expect(element.map).toBeDefined());
    await element.map?.ready;
    // The link now names a basemap that both lists offer.
    element.map?.setView(SAVED, { animate: false });
    const first = element.map;
    for (const step of steps) {
      step(element);
    }
    element.setAttribute("latitude", "42");
    await vi.waitFor(() => expect(element.map).not.toBe(first));
    await element.map?.ready;
    await vi.waitFor(() => {
      expect(drawnBy(tools.adapters.at(-1))).toBe(own.id);
      expect(element.map?.getView().center.lat).toBe(42);
    });
    expect(errors).not.toHaveBeenCalled();
  });
});

/** The settings of a host, and how many subscriptions to them are held. */
function countedSettings() {
  const settings = new MemorySettingsStore();
  const subscribe = settings.subscribe.bind(settings);
  let held = 0;
  vi.spyOn(settings, "subscribe").mockImplementation((listener) => {
    held += 1;
    const release = subscribe(listener);
    return () => {
      held -= 1;
      release();
    };
  });
  return { settings, held: () => held };
}

describe("a mount that throws after its controller is made", () => {
  it("lets go of the services and leaves the element free", () => {
    const { settings, held } = countedSettings();
    const element = container();
    element.getBoundingClientRect = () => {
      throw new Error("no layout");
    };
    expect(() =>
      mountOn(element, {
        ...harness(),
        dependencies: {
          ...harness().dependencies,
          decorateServices: (services: Services) => ({
            ...services,
            settings,
          }),
        },
      }),
    ).toThrow("no layout");
    expect(held()).toBe(0);
    expect(element.hasAttribute("data-mapcairn")).toBe(false);
  });
});

describe("what a mounted map keeps", () => {
  it("writes a move to the link, and saves the view when it is destroyed", async () => {
    const state = hostState();
    const { handle } = await mountedOver(state);
    handle.setView(LINKED, { animate: false });
    await vi.waitFor(() => expect(state.url.writes.length).toBeGreaterThan(0));
    expect(serialiseUrlHash(state.url.read())).toBe(
      "#map=12.35/-26.20410/28.04730&basemap=bright",
    );
    handle.destroy();
    expect(state.settings.get().lastView).toEqual(LINKED);
  });

  it("turns on the layers the link names, and keeps them in the link", async () => {
    const state = hostState();
    const id = SAMPLE_TILE_LAYER.id;
    state.url.write({ layers: { enabled: [id], controls: {} } });
    const { handle, tools } = await mountedOver(state, {
      tools: ["map-options"],
      layers: [SAMPLE_TILE_LAYER],
    });
    await vi.waitFor(() =>
      expect(tools.adapters[0]?.drawnLayers().map((l) => l.id)).toContain(id),
    );
    handle.setView(LINKED, { animate: false });
    await vi.waitFor(() => expect(state.url.read().view).toEqual(LINKED));
    expect(state.url.read().layers?.enabled).toEqual([id]);
  });

  it("follows the layer catalogue and the selection while it is drawn, and stops following when it is destroyed", async () => {
    let following = 0;
    const count = <
      T extends {
        getState(): unknown;
        subscribe(listener: () => void): () => void;
      },
    >(
      source: T,
    ): T => ({
      ...source,
      getState: source.getState.bind(source),
      subscribe: (listener: () => void) => {
        following += 1;
        const stop = source.subscribe(listener);
        return () => {
          following -= 1;
          stop();
        };
      },
    });
    const tools = harness();
    const handle = mountOn(
      container(),
      {
        ...tools,
        dependencies: {
          ...tools.dependencies,
          decorateServices: (services: Services) => ({
            ...services,
            layers: count(new FakeLayerCatalogue([SAMPLE_TILE_LAYER])),
            selection: count(new MemoryFeatureSelection()),
          }),
        },
      },
      {},
    );
    await drawn(handle);
    expect(following).toBeGreaterThan(0);
    handle.destroy();
    await vi.waitFor(() => expect(following).toBe(0));
  });

  it("leaves a link's layers out of the link without Map options, which shows no layer", async () => {
    const state = hostState();
    state.url.write({
      layers: { enabled: [SAMPLE_TILE_LAYER.id], controls: {} },
    });
    const { handle } = await mountedOver(state, {
      layers: [SAMPLE_TILE_LAYER],
    });
    handle.setView(LINKED, { animate: false });
    await vi.waitFor(() => expect(state.url.read().view).toEqual(LINKED));
    expect(serialiseUrlHash(state.url.read())).toBe(
      "#map=12.35/-26.20410/28.04730&basemap=bright",
    );
  });

  it("writes the layers to the link as one is turned on", async () => {
    const state = hostState();
    const { element } = await mountedOver(state, {
      tools: ["map-options"],
      layers: [SAMPLE_TILE_LAYER],
    });
    (await button(element, "Map options")).click();
    (
      await find(
        element,
        `[data-testid="layer-${SAMPLE_TILE_LAYER.id}"] [role="switch"]`,
      )
    ).click();
    await vi.waitFor(() =>
      expect(state.url.read().layers?.enabled).toEqual([SAMPLE_TILE_LAYER.id]),
    );
  });

  it("saves a basemap the person picked, once it has loaded", async () => {
    const state = hostState();
    const { element } = await mountedOver(state, { tools: ["map-options"] });
    (await button(element, "Map options")).click();
    (await find(element, 'input[type="radio"][value="liberty"]')).click();
    await vi.waitFor(() =>
      expect(state.settings.get().basemapId).toBe("liberty"),
    );
    expect(state.url.read().basemapId).toBe("liberty");
  });
});

describe("measuring on a mounted map", () => {
  async function measuringTwoPoints() {
    const mounted = await mountedOver(hostState(), {
      tools: ["measure", "settings"],
    });
    (await button(mounted.element, MEASURE)).click();
    await find(mounted.element, TOOLBAR);
    mounted.tools.adapters[0]?.simulateClick({ lat: 10, lng: 10 });
    mounted.tools.adapters[0]?.simulateClick({ lat: 10, lng: 11 });
    const readout = await vi.waitFor(() => {
      const text = mounted.element.querySelector(
        '[data-testid="measure-readout"]',
      )?.textContent;
      expect(text).toMatch(/km/);
      return text as string;
    });
    return { ...mounted, readout };
  }

  it("keeps the points under a sheet, and returns to the tool with focus on Measure", async () => {
    const { element, readout } = await measuringTwoPoints();
    (await button(element, "Settings")).click();
    await gone(element, TOOLBAR);
    press(await sheet(element), "Escape");
    expect(
      (await find(element, '[data-testid="measure-readout"]')).textContent,
    ).toBe(readout);
    const measure = await button(element, MEASURE);
    await vi.waitFor(() => expect(document.activeElement).toBe(measure));
  });

  it("returns from the sheet to the measurement with Escape on the map region", async () => {
    const { element, readout } = await measuringTwoPoints();
    (await button(element, "Settings")).click();
    await gone(element, TOOLBAR);
    press(await region(element), "Escape");
    expect(
      (await find(element, '[data-testid="measure-readout"]')).textContent,
    ).toBe(readout);
  });

  it("ends with Escape from the toolbar, and returns focus to Measure", async () => {
    const { element } = await measuringTwoPoints();
    press(await find(element, '[data-testid="measure-done"]'), "Escape");
    await gone(element, TOOLBAR);
    const measure = await button(element, MEASURE);
    await vi.waitFor(() => expect(document.activeElement).toBe(measure));
  });

  it("is ended by Escape on its own map only", async () => {
    const first = await measuringTwoPoints();
    const second = await measuringTwoPoints();
    press(await find(first.element, '[data-testid="measure-done"]'), "Escape");
    await gone(first.element, TOOLBAR);
    expect(second.element.querySelector(TOOLBAR)).not.toBeNull();
  });
});

describe("the pin on a mounted map", () => {
  const words = (element: HTMLElement) =>
    element.querySelector('[data-testid="live-region-polite"]')?.textContent;

  it("is dropped with P, announced, with focus on the heading of its card", async () => {
    const { element } = await mountedOver(hostState(), {
      tools: ["map-options"],
    });
    press(await region(element), "p");
    await find(element, MARKER);
    await vi.waitFor(() => expect(words(element)).toContain("Pin dropped"));
    await vi.waitFor(() =>
      expect(document.activeElement?.textContent).toBe("Dropped pin"),
    );
  });

  it("is dropped where the map is right-clicked or long-pressed", async () => {
    const { element } = await mountedOver(hostState(), {
      tools: ["map-options"],
    });
    (await region(element)).dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: 10,
        clientY: 10,
      }),
    );
    await find(element, MARKER);
  });

  it("is cleared with a button, announced, with focus back on the map", async () => {
    const { element } = await mountedOver(hostState(), {
      tools: ["map-options"],
    });
    const map = await region(element);
    press(map, "p");
    (await find(element, '[data-testid="pin-clear"]')).click();
    await gone(element, MARKER);
    await vi.waitFor(() => expect(document.activeElement).toBe(map));
    const cleared = formatMessage(
      createMessageCatalogue("en-GB", EN_GB_CATALOGUE, EN_GB_CATALOGUE),
      announcePinCleared(),
    );
    await vi.waitFor(() => expect(words(element)).toContain(cleared), {
      timeout: 3000,
    });
  });

  it("shows its card again from the panel, and goes back to the Pin section", async () => {
    const { element } = await mountedOver(hostState(), {
      tools: ["map-options"],
    });
    const opener = await button(element, "Map options");
    press(await region(element), "p");
    await find(element, '[data-testid="pin-card"]');
    opener.click();
    await gone(element, '[data-testid="pin-card"]');

    (await find(element, '[data-testid="show-pin-button"]')).click();
    await find(element, '[data-testid="pin-card"]');
    await vi.waitFor(() =>
      expect(document.activeElement?.textContent).toBe("Dropped pin"),
    );
    (await find(element, '[data-testid="sheet-back"]')).click();

    await gone(element, '[data-testid="pin-card"]');
    await vi.waitFor(() => {
      expect(document.activeElement?.tagName).toBe("H3");
      expect(document.activeElement?.textContent).toBe("Pin");
    });
  });

  it("is cleared from its card, which closes the sheet", async () => {
    const { element } = await mountedOver(hostState(), {
      tools: ["map-options"],
    });
    press(await region(element), "p");
    (await find(element, '[data-testid="pin-clear"]')).click();

    await gone(element, MARKER);
    await vi.waitFor(() =>
      expect(
        element
          .querySelector('[data-testid="map-options-sheet"]')
          ?.getAttribute("data-state"),
      ).toBe("closed"),
    );
  });

  it("is dropped at the place pressed, not at the centre", async () => {
    const { element, tools } = await mountedOver(hostState(), {
      tools: ["map-options"],
    });
    const point = { x: 100, y: 50 };
    (await region(element)).dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: point.x,
        clientY: point.y,
      }),
    );
    const pressed = tools.adapters[0]?.unproject(point);
    expect(pressed).not.toEqual(tools.adapters[0]?.getView().center);
    const said = formatMessage(
      createMessageCatalogue("en-GB", EN_GB_CATALOGUE, EN_GB_CATALOGUE),
      announcePinDropped(pressed as LatLng),
    );
    await vi.waitFor(() => expect(words(element)).toContain(said), {
      timeout: 3000,
    });
  });

  it("has no key or press without Map options, which is where it is cleared", async () => {
    const { element } = await mountedOver(hostState(), {
      tools: ["settings"],
    });
    const map = await region(element);
    press(map, "p");
    map.dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true }),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(element.querySelector(MARKER)).toBeNull();
  });
});

describe("a full-height sheet on a mounted map", () => {
  it("makes the map behind it inert, and Close returns focus to its button", async () => {
    const { element } = await mountedOver(hostState(), {
      tools: ["settings"],
    });
    const map = await region(element);
    const opener = await button(element, "Settings");
    opener.click();
    (await button(element, "Resize panel")).click();
    await vi.waitFor(() => expect(map.closest("[inert]")).not.toBeNull());
    expect((await sheet(element)).getAttribute("data-detent")).toBe("full");
    (await button(element, "Close")).click();
    await vi.waitFor(() => expect(map.closest("[inert]")).toBeNull());
    await vi.waitFor(() => expect(document.activeElement).toBe(opener));
  });
});

describe("the sheet of a mounted map", () => {
  it("announces its new detent through the map's announcer", async () => {
    const { element } = await mountedOver(hostState(), {
      tools: ["settings"],
    });
    (await button(element, "Settings")).click();

    (await button(element, "Resize panel")).click();

    const said = formatMessage(
      createMessageCatalogue("en-GB", EN_GB_CATALOGUE, EN_GB_CATALOGUE),
      announceDetent("full"),
    );
    await vi.waitFor(() =>
      expect(
        element.querySelector('[data-testid="live-region-polite"]')
          ?.textContent,
      ).toContain(said),
    );
  });
});

describe("an element's first map over a shared link", () => {
  it("starts where the link says, which the page's markup does not override", async () => {
    const url = new MemoryUrlState({ view: LINKED });
    const element = hostElement(
      createFakeServices({ layers: emptyLayerCatalogue, url }),
    );
    element.setAttribute("zoom", "5");
    document.body.append(element);
    // The element draws in a microtask it queued first; the engine is later.
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    expect(element.map?.getView()).toEqual(LINKED);
    await element.map?.ready;
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(element.map?.getView()).toEqual(LINKED);
  });
});

describe("what destroying a mounted map leaves", () => {
  it("takes away its own key listener", async () => {
    const element = container();
    const added = vi.spyOn(document, "addEventListener");
    const removed = vi.spyOn(document, "removeEventListener");
    const handle = mountOn(element, harness(), { tools: ["settings"] });
    await drawn(handle);
    // React names a capture option for each of its listeners; the map does not.
    const own = added.mock.calls
      .filter((call) => call[0] === "keydown" && call.length === 2)
      .map((call) => call[1]);
    expect(own).toHaveLength(1);
    handle.destroy();
    expect(removed).toHaveBeenCalledWith("keydown", own[0]);
  });

  it("saves no view when the map never moved", async () => {
    const state = hostState();
    const { handle } = await mountedOver(state);
    handle.destroy();
    expect(state.settings.get().lastView).toBeNull();
  });
});

describe("one surface at a time on a mounted map", () => {
  it("closes the sheet when the search box takes focus", async () => {
    const { element } = await mountedOver(hostState(), {
      tools: ["search", "settings"],
      services: {
        search: { search: async () => [], reverse: async () => null },
      },
    });
    const opener = await button(element, "Settings");
    opener.click();
    await vi.waitFor(() =>
      expect(opener.getAttribute("aria-expanded")).toBe("true"),
    );
    (await find(element, '[role="combobox"]')).focus();
    await vi.waitFor(() =>
      expect(opener.getAttribute("aria-expanded")).toBe("false"),
    );
  });

  it("keeps the Settings title while the sheet closes", async () => {
    const { element } = await mountedOver(hostState(), {
      tools: ["settings", "map-options"],
    });
    const opener = await button(element, "Settings");
    opener.click();
    await vi.waitFor(() =>
      expect(opener.getAttribute("aria-expanded")).toBe("true"),
    );
    opener.click();
    await vi.waitFor(() =>
      expect(opener.getAttribute("aria-expanded")).toBe("false"),
    );
    expect((await sheet(element)).querySelector("h2")?.textContent).toBe(
      "Settings and help",
    );
  });
});
