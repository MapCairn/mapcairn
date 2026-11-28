// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  announcePinCleared,
  createFakeServices,
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  emptyLayerCatalogue,
  formatMessage,
  MemorySettingsStore,
  MemoryUrlState,
  SAMPLE_TILE_LAYER,
  type Services,
  serialiseUrlHash,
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

describe("a view the page writes as the element draws the map again", () => {
  it("is where the redrawn map is, over what the map saved before", async () => {
    const services = createFakeServices({ layers: emptyLayerCatalogue });
    defineMapCairnElement("test-redraw-map");
    const element = document.createElement(
      "test-redraw-map",
    ) as MapCairnMapElement;
    element.getBoundingClientRect = () =>
      ({ height: 300, width: 400 }) as DOMRect;
    element.services = services;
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
    element.remove();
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

  it("is dropped with P, announced, with focus on the Pin heading", async () => {
    const { element } = await mountedOver(hostState(), {
      tools: ["map-options"],
    });
    press(await region(element), "p");
    await find(element, MARKER);
    await vi.waitFor(() => expect(words(element)).toContain("Pin dropped"));
    await vi.waitFor(() =>
      expect(document.activeElement?.textContent).toBe("Pin"),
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

  it("is cleared from the open sheet, with focus on Drop pin", async () => {
    const { element } = await mountedOver(hostState(), {
      tools: ["map-options"],
    });
    const opener = await button(element, "Map options");
    press(await region(element), "p");
    await find(element, '[data-testid="pin-clear"]');
    opener.click();
    await vi.waitFor(() =>
      expect(opener.getAttribute("aria-expanded")).toBe("true"),
    );
    (await find(element, '[data-testid="pin-clear"]')).click();
    await gone(element, MARKER);
    await vi.waitFor(() =>
      expect(document.activeElement?.getAttribute("data-testid")).toBe(
        "drop-pin-button",
      ),
    );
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
