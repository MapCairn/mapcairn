// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * What a mounted map does when a basemap cannot be drawn: it keeps the
 * basemap it had, says so, and lets the person go back.
 */
import {
  type BasemapDefinition,
  EN_US_CATALOG,
  FakeDevicePreferences,
  FakeMapAdapter,
  getBasemap,
  MapEngineError,
  type MapEvents,
  MemorySettingsStore,
  MemoryUrlState,
  type Services,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  type Harness,
  harness,
  mountOn,
} from "./elementTestHarness";
import type { MapCairnOptions, MapHandle } from "./types";

afterEach(destroyMounted);

const BANNER = '[data-testid="basemap-error"]';
const FAILED = EN_US_CATALOG["app.banner.basemapFailed"];
const GO_BACK = EN_US_CATALOG["app.banner.usePreviousBasemap"];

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

/** Waits for the message to carry the words: it is a live region, so its text can follow it. */
function says(element: HTMLElement, words: string): Promise<void> {
  return vi.waitFor(() =>
    expect(element.querySelector(BANNER)?.textContent).toContain(words),
  );
}

const radio = (element: HTMLElement, id: string) =>
  find(
    element,
    `input[type="radio"][value="${id}"]`,
  ) as Promise<HTMLInputElement>;

function mounted(
  options: MapCairnOptions = { tools: ["layers"] },
  tools: Harness = harness(),
) {
  const state = {
    url: new MemoryUrlState(),
    settings: new MemorySettingsStore(),
    preferences: new FakeDevicePreferences(),
  };
  const element = container();
  const handle: MapHandle = mountOn(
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
  return { element, handle, state, tools };
}

async function opened(options?: MapCairnOptions) {
  const made = mounted(options);
  await drawn(made.handle);
  (await button(made.element, "Layers")).click();
  return made;
}

describe("a basemap that cannot be loaded", () => {
  it("is said, shown as chosen, kept off the saved settings and the link, and the map keeps drawing what it had", async () => {
    const { element, tools, state } = await opened();
    const adapter = tools.adapters[0] as FakeMapAdapter;
    adapter.failNextBasemap();
    (await radio(element, "liberty")).click();
    await says(element, FAILED);
    expect((await radio(element, "liberty")).checked).toBe(true);
    expect(state.settings.get().basemapId).toBeNull();
    expect(state.url.read().basemapId).not.toBe("liberty");
    // The map asked for Liberty once and was not asked again to draw it.
    expect(adapter.setBasemap).toHaveBeenCalledTimes(1);
  });

  it("keeps crediting the basemap that is drawn, not the one that failed", async () => {
    const { element, tools } = await opened();
    const credits = () =>
      element.querySelector('[data-chrome="attribution"]')?.textContent;
    const before = credits();
    expect(before).toBeTruthy();
    (tools.adapters[0] as FakeMapAdapter).failNextBasemap();
    (await radio(element, "osm")).click();
    await find(element, BANNER);
    expect(credits()).toBe(before);
  });

  it("keeps naming the basemap that is drawn in a saved image", async () => {
    const { element, tools } = await opened();
    const adapter = tools.adapters[0] as FakeMapAdapter;
    const save = async () => {
      const before = adapter.imageRequests.length;
      (await find(element, '[data-testid="save-image-button"]')).click();
      await vi.waitFor(() =>
        expect(adapter.imageRequests.length).toBeGreaterThan(before),
      );
      return adapter.imageRequests[before]?.attribution;
    };
    const before = await save();
    expect(before).toBeTruthy();
    adapter.failNextBasemap();
    (await radio(element, "osm")).click();
    await find(element, BANNER);
    expect(await save()).toBe(before);
  });

  it("credits the basemap it draws once it loads", async () => {
    const { element } = await opened();
    const credits = () =>
      element.querySelector('[data-chrome="attribution"]')?.textContent;
    const before = credits();
    (await radio(element, "osm")).click();
    await vi.waitFor(() => expect(credits()).not.toBe(before));
  });

  it("goes back to the basemap that is drawn, from the banner's action", async () => {
    const { element, tools } = await opened();
    (tools.adapters[0] as FakeMapAdapter).failNextBasemap();
    (await radio(element, "liberty")).click();
    const action = await vi.waitFor(() => {
      const found = [
        ...element.querySelectorAll<HTMLElement>(`${BANNER} button`),
      ].find((candidate) => candidate.textContent === GO_BACK);
      expect(found).toBeDefined();
      return found as HTMLElement;
    });
    action.click();
    await gone(element, BANNER);
    expect((await radio(element, "bright")).checked).toBe(true);
  });

  it("goes back when the message is dismissed too, so the picker matches the map", async () => {
    const { element, tools } = await opened();
    (tools.adapters[0] as FakeMapAdapter).failNextBasemap();
    (await radio(element, "liberty")).click();
    (await find(element, `${BANNER} button[aria-label="Dismiss"]`)).click();
    await gone(element, BANNER);
    expect((await radio(element, "bright")).checked).toBe(true);
  });

  it("saves the basemap on screen when it is picked again, which loads nothing", async () => {
    const { element, tools, state } = await opened();
    (tools.adapters[0] as FakeMapAdapter).failNextBasemap();
    (await radio(element, "liberty")).click();
    await find(element, BANNER);
    (await radio(element, "bright")).click();
    await gone(element, BANNER);
    expect(state.settings.get().basemapId).toBe("bright");
  });
});

describe("a map that cannot start on a basemap", () => {
  /** An engine that fails its first mount, as one whose style cannot load does. */
  function failsOnce(): Harness {
    const adapters: FakeMapAdapter[] = [];
    return {
      adapters,
      dependencies: {
        createMapAdapter: () => {
          const adapter = new FakeMapAdapter(
            adapters.length === 0 ? { failMount: "load-failed" } : {},
          );
          vi.spyOn(adapter, "mount");
          adapters.push(adapter);
          return adapter;
        },
      },
    };
  }

  it("draws the default instead, and says so", async () => {
    const tools = failsOnce();
    const { element, handle } = mounted(
      { basemap: "liberty", tools: ["layers"] },
      tools,
    );
    await handle.ready.catch(() => {});
    await says(element, FAILED);
    // The picker keeps showing the basemap the page asked to start on.
    (await button(element, "Layers")).click();
    expect((await radio(element, "liberty")).checked).toBe(true);
    await vi.waitFor(() => expect(tools.adapters).toHaveLength(2));
    expect(tools.adapters[1]?.mount).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        basemap: expect.objectContaining({ id: "bright" }),
      }),
    );
  });

  it("saves a basemap picked after the engine stopped, and names it in the link", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { element, tools, state } = await opened();
    tools.adapters[0]?.simulateFatalError();
    (await radio(element, "liberty")).click();
    await vi.waitFor(() =>
      expect(state.settings.get().basemapId).toBe("liberty"),
    );
    expect(tools.adapters).toHaveLength(2);
    expect(state.url.read().basemapId).toBe("liberty");
  });

  it("asks a later engine for the view the map had, not for one asked before the first draw", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { element, handle, tools } = mounted();
    handle.setView({ zoom: 9 });
    await drawn(handle);
    handle.setView({ zoom: 3 });
    tools.adapters[0]?.simulateFatalError();
    (await button(element, "Layers")).click();
    (await radio(element, "liberty")).click();
    await vi.waitFor(() => expect(tools.adapters[1]?.mountCount).toBe(1));
    await vi.waitFor(() =>
      expect(element.querySelector('[data-testid="engine-error"]')).toBeNull(),
    );
    expect(tools.adapters[1]?.getView().zoom).toBe(3);
    expect(handle.getView().zoom).toBe(3);
  });

  it("shows the result a page asked for before the map had drawn", async () => {
    const { handle } = mounted();
    handle.showResult({ center: { lat: 50, lng: 5 } });
    await drawn(handle);
    expect(handle.getView().center).toEqual({ lat: 50, lng: 5 });
  });

  it("shows the view a page asked for before the first basemap failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const tools = harness();
    let starts = 0;
    const createMapAdapter = () => {
      const adapter = tools.dependencies.createMapAdapter() as FakeMapAdapter;
      const mountAdapter = adapter.mount.bind(adapter);
      adapter.mount = async (...given) => {
        starts += 1;
        if (starts === 1) {
          throw new MapEngineError("load-failed");
        }
        await mountAdapter(...given);
      };
      return adapter;
    };
    const handle = mountOn(
      container(),
      { ...tools, dependencies: { createMapAdapter } },
      { basemap: "liberty" },
    );
    handle.setView({ zoom: 9 });
    await vi.waitFor(() => expect(handle.getView().zoom).toBe(9));
    expect(starts).toBe(2);
  });

  it("saves the default when the person goes back", async () => {
    const tools = failsOnce();
    const { element, handle, state } = mounted(
      { basemap: "liberty", tools: ["layers"] },
      tools,
    );
    await handle.ready.catch(() => {});
    (await find(element, `${BANNER} button[aria-label="Dismiss"]`)).click();
    await vi.waitFor(() =>
      expect(state.settings.get().basemapId).toBe("bright"),
    );
  });
});

describe("a basemap whose tiles all fail", () => {
  it("names it, goes back to the one drawn before and disables it in the picker", async () => {
    const { element, tools } = await opened();
    const adapter = tools.adapters[0] as FakeMapAdapter;
    (await radio(element, "liberty")).click();
    await vi.waitFor(() => expect(adapter.setBasemap).toHaveBeenCalledTimes(1));
    await vi.waitFor(async () =>
      expect((await radio(element, "liberty")).checked).toBe(true),
    );
    adapter.simulateBasemapUnavailable();
    await says(element, "Liberty is not available right now.");
    await vi.waitFor(async () =>
      expect((await radio(element, "liberty")).disabled).toBe(true),
    );
    await vi.waitFor(() => expect(adapter.setBasemap).toHaveBeenCalledTimes(2));
    expect(adapter.setBasemap).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: "bright" }),
    );
  });

  it("never goes back to a basemap already reported down, whichever the map drew before", async () => {
    // An engine that lets the test report a basemap that is not the one drawn.
    class ReportingAdapter extends FakeMapAdapter {
      readonly reports: ((basemap: BasemapDefinition) => void)[] = [];
      override on<K extends keyof MapEvents>(
        event: K,
        handler: (payload: MapEvents[K]) => void,
      ): () => void {
        if (event === "basemapUnavailable") {
          this.reports.push(
            handler as unknown as (basemap: BasemapDefinition) => void,
          );
        }
        return super.on(event, handler);
      }
    }
    const adapters: ReportingAdapter[] = [];
    const tools: Harness = {
      adapters,
      dependencies: {
        createMapAdapter: () => {
          const adapter = new ReportingAdapter();
          vi.spyOn(adapter, "setBasemap");
          adapters.push(adapter);
          return adapter;
        },
      },
    };
    const made = mounted({ tools: ["layers"] }, tools);
    await drawn(made.handle);
    (await button(made.element, "Layers")).click();
    const adapter = adapters[0] as ReportingAdapter;
    const liberty = getBasemap("liberty") as BasemapDefinition;
    // Bright, then Liberty, then Streets: Liberty is the one drawn before.
    (await radio(made.element, "liberty")).click();
    await vi.waitFor(() => expect(adapter.setBasemap).toHaveBeenCalledTimes(1));
    (await radio(made.element, "osm")).click();
    await vi.waitFor(() => expect(adapter.setBasemap).toHaveBeenCalledTimes(2));
    for (const report of adapter.reports) {
      report(liberty);
    }
    await vi.waitFor(async () =>
      expect((await radio(made.element, "liberty")).disabled).toBe(true),
    );
    adapter.simulateBasemapUnavailable();
    await find(made.element, BANNER);
    expect(adapter.setBasemap).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: "bright" }),
    );
  });

  it("trusts the basemap again once it draws", async () => {
    const { element, tools, handle } = await opened();
    const adapter = tools.adapters[0] as FakeMapAdapter;
    (await radio(element, "liberty")).click();
    await vi.waitFor(() => expect(adapter.setBasemap).toHaveBeenCalledTimes(1));
    adapter.simulateBasemapUnavailable();
    await vi.waitFor(async () =>
      expect((await radio(element, "liberty")).disabled).toBe(true),
    );
    // The page asks for it again, and it draws.
    handle.update({ basemap: "liberty" });
    await vi.waitFor(() => expect(adapter.setBasemap).toHaveBeenCalledTimes(3));
    (await radio(element, "osm")).click();
    await vi.waitFor(async () =>
      expect((await radio(element, "osm")).checked).toBe(true),
    );
    expect((await radio(element, "liberty")).disabled).toBe(false);
  });

  it("is ignored while the device is offline: no message, no mark in the picker, and no switch", async () => {
    const { element, tools, state } = await opened();
    const adapter = tools.adapters[0] as FakeMapAdapter;
    (await radio(element, "liberty")).click();
    await vi.waitFor(() => expect(adapter.setBasemap).toHaveBeenCalledTimes(1));
    state.preferences.set({ online: false });
    adapter.simulateBasemapUnavailable();
    await vi.waitFor(() => expect(adapter.setBasemap).toHaveBeenCalledTimes(1));
    expect(element.querySelector(BANNER)).toBeNull();
    // The chosen basemap is never disabled, but a mark puts words in its label.
    const label = async () =>
      (await radio(element, "liberty")).closest("label")?.textContent;
    expect(await label()).not.toContain("Not available right now");

    // Back online, the same outage is judged as usual.
    state.preferences.set({ online: true });
    adapter.simulateBasemapUnavailable();
    await says(element, "Liberty is not available right now.");
    expect(await label()).toContain("Not available right now");
  });

  it("offers no way back when the basemap is all the map has left", async () => {
    const { element, tools } = await opened();
    (tools.adapters[0] as FakeMapAdapter).simulateBasemapUnavailable();
    // The default is down and there is nothing before it: the map stays.
    await says(element, "Bright is not available right now.");
    await find(element, `${BANNER} button[aria-label="Dismiss"]`);
    const labels = [...element.querySelectorAll(`${BANNER} button`)].map(
      (candidate) => candidate.textContent,
    );
    expect(labels).not.toContain(GO_BACK);
  });
});
