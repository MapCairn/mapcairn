// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  getBasemap,
  serializeUrlHash,
  type ViewState,
} from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PAGE_VIEW, testController } from "./controllerTestHarness";
import { SAVE_VIEW_DELAY_MS } from "./linkAndSavedView";

const LINKED: ViewState = {
  center: { lat: -26.2041, lng: 28.0473 },
  zoom: 12.35,
  bearing: 0,
};
const SAVED: ViewState = { center: { lat: 1, lng: 2 }, zoom: 3, bearing: 90 };
const MOVED: ViewState = {
  center: { lat: -33.9, lng: 18.4 },
  zoom: 11,
  bearing: 0,
};

function basemap(id: string) {
  const found = getBasemap(id);
  if (!found) {
    throw new Error(`No basemap ${id}`);
  }
  return found;
}

function withSettings(saved: {
  lastView?: ViewState;
  basemapId?: string;
  theme?: "light" | "dark";
}) {
  const services = createFakeServices();
  services.fakes.settings.set(saved);
  return services;
}

describe("where a map starts", () => {
  it("is at the shared link's view first", () => {
    const { controller } = testController({
      services: withSettings({ lastView: SAVED }),
      link: { view: LINKED },
    });
    expect(controller.initialView).toEqual(LINKED);
  });

  it("is at the saved view without a link", () => {
    const { controller } = testController({
      services: withSettings({ lastView: SAVED }),
    });
    expect(controller.initialView).toEqual(SAVED);
  });

  it("is at the view the page wrote, or the default, with neither", () => {
    expect(testController().controller.initialView).toEqual(PAGE_VIEW);
  });

  it("settles the view and the basemap each on its own", () => {
    const { controller } = testController({
      services: withSettings({ lastView: SAVED }),
      link: { basemapId: "positron" },
    });
    expect(controller.initialView).toEqual(SAVED);
    expect(controller.getState().basemapId).toBe("positron");
  });

  it.each([
    ["the link", "positron", "liberty", "dark", "positron"],
    ["the saved choice", undefined, "liberty", "dark", "liberty"],
    ["the page", undefined, null, "dark", "dark"],
    ["the default", undefined, null, undefined, "bright"],
  ])("takes the basemap from %s", (_source, linked, saved, page, shown) => {
    const { controller } = testController({
      services: withSettings(saved === null ? {} : { basemapId: saved }),
      ...(linked === undefined ? {} : { link: { basemapId: linked } }),
      ...(page === undefined ? {} : { pageBasemapId: page }),
    });
    expect(controller.getState().basemapId).toBe(shown);
  });

  it("treats a saved basemap that is not offered as no choice, and leaves the saved value alone", () => {
    const services = withSettings({ basemapId: "maptoolkit-dark" });
    const { controller } = testController({
      services,
      pageBasemapId: "dark",
    });
    expect(controller.getState().basemapId).toBe("dark");
    expect(services.settings.get().basemapId).toBe("maptoolkit-dark");
  });

  it.each([
    ["no basemap from the page", undefined],
    ["one from the page", "dark"],
  ])(
    "takes the saved choice under a link that names no offered basemap, with %s",
    (_name, page) => {
      const { controller } = testController({
        services: withSettings({ basemapId: "positron" }),
        link: { basemapId: "retired-basemap" },
        ...(page === undefined ? {} : { pageBasemapId: page }),
      });
      expect(controller.getState().basemapId).toBe("positron");
    },
  );

  it("hands on the layers the link names", () => {
    const layers = { enabled: ["a"], controls: { a: { mode: "dots" } } };
    expect(
      testController({ link: { layers } }).controller.linkedLayers,
    ).toEqual(layers);
  });

  it("writes and saves nothing by starting", () => {
    const services = createFakeServices();
    const write = vi.spyOn(services.fakes.settings, "set");
    testController({ services });
    expect(services.fakes.url.writes).toEqual([]);
    expect(write).not.toHaveBeenCalled();
  });
});

describe("the basemap choice", () => {
  it("is saved once the map has loaded it, under the same setting and values", () => {
    const { controller, services } = testController();
    controller.chooseBasemap("positron");
    expect(controller.getState().basemapId).toBe("positron");
    expect(services.settings.get().basemapId).toBeNull();
    expect(services.fakes.url.writes).toEqual([]);
    controller.basemapApplied(basemap("positron"));
    expect(services.settings.get().basemapId).toBe("positron");
    expect(services.fakes.url.writes.at(-1)).toMatchObject({
      basemapId: "positron",
    });
  });

  it("is saved at once when the map already shows it", () => {
    const { controller, services } = testController();
    controller.chooseBasemap("bright");
    expect(services.settings.get().basemapId).toBe("bright");
  });

  it("is shown and written over the shared link's once picked and loaded", () => {
    const { controller, services } = testController({
      link: { basemapId: "positron" },
    });
    controller.chooseBasemap("liberty");
    controller.basemapApplied(basemap("liberty"));
    expect(controller.getState().basemapId).toBe("liberty");
    expect(services.fakes.url.writes.at(-1)).toMatchObject({
      basemapId: "liberty",
    });
  });

  it("keeps the link's basemap through a change of another setting", () => {
    const { controller, services } = testController({
      link: { basemapId: "positron" },
    });
    services.settings.set({ units: "imperial" });
    expect(controller.getState().basemapId).toBe("positron");
  });

  it("is not saved by being picked again while it loads", () => {
    const { controller, services } = testController();
    controller.chooseBasemap("positron");
    controller.chooseBasemap("positron");
    expect(services.settings.get().basemapId).toBeNull();
  });

  it("is the last of two picked while the first loads", () => {
    const { controller, services } = testController();
    controller.chooseBasemap("positron");
    controller.chooseBasemap("liberty");
    controller.basemapApplied(basemap("positron"));
    expect(services.settings.get().basemapId).toBeNull();
    controller.basemapApplied(basemap("liberty"));
    expect(services.settings.get().basemapId).toBe("liberty");
  });

  it("gives way to a change by the page while it loads", () => {
    const { controller, services } = testController();
    controller.chooseBasemap("positron");
    controller.setPageBasemap("dark");
    expect(controller.getState().basemapId).toBe("dark");
    controller.basemapApplied(basemap("positron"));
    expect(services.settings.get().basemapId).toBeNull();
    expect(controller.getState().basemapId).toBe("dark");
  });

  it("is not saved by a report about another basemap", () => {
    const { controller, services } = testController();
    controller.chooseBasemap("positron");
    controller.basemapApplied(basemap("liberty"));
    expect(services.settings.get().basemapId).toBeNull();
    expect(controller.getState().basemapId).toBe("positron");
  });

  it("is kept when the theme changes", () => {
    const { controller, services } = testController();
    controller.chooseBasemap("positron");
    controller.basemapApplied(basemap("positron"));
    services.settings.set({ theme: "dark" });
    expect(controller.getState().basemapId).toBe("positron");
  });

  it("follows the saved setting when it changes elsewhere", () => {
    const { controller, services } = testController();
    services.settings.set({ basemapId: "liberty" });
    expect(controller.getState().basemapId).toBe("liberty");
  });

  it("follows the theme, saving nothing, for a person who never chose", () => {
    const { controller, services } = testController();
    controller.viewChanged(MOVED);
    services.fakes.theme.setSystemTheme("dark");
    expect(controller.getState().basemapId).toBe("fiord");
    expect(services.settings.get().basemapId).toBeNull();
    expect(services.fakes.url.writes.at(-1)).toEqual({
      view: MOVED,
      basemapId: "fiord",
    });
  });

  it("drops a link's basemap when a person with no saved choice changes the theme", () => {
    const { controller, services } = testController({
      link: { basemapId: "positron" },
    });
    services.settings.set({ theme: "dark" });
    expect(controller.getState().basemapId).toBe("fiord");
  });

  it("keeps a link's basemap through a theme change when a choice is saved", () => {
    const { controller, services } = testController({
      services: withSettings({ basemapId: "liberty" }),
      link: { basemapId: "positron" },
    });
    services.settings.set({ theme: "dark" });
    expect(controller.getState().basemapId).toBe("positron");
  });

  it("takes a later change by the page over the saved choice, without saving it", () => {
    const services = withSettings({ basemapId: "liberty" });
    const { controller } = testController({
      services,
      link: { basemapId: "positron" },
    });
    controller.setPageBasemap("dark");
    expect(controller.getState().basemapId).toBe("dark");
    expect(services.settings.get().basemapId).toBe("liberty");
    expect(services.fakes.url.writes.at(-1)).toMatchObject({
      basemapId: "dark",
    });
  });

  it("takes the person's pick over an earlier change by the page", () => {
    const { controller, services } = testController();
    controller.setPageBasemap("dark");
    controller.chooseBasemap("liberty");
    controller.basemapApplied(basemap("liberty"));
    expect(controller.getState().basemapId).toBe("liberty");
    expect(services.settings.get().basemapId).toBe("liberty");
  });
});

describe("the shared link and the saved view", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("writes a settled view to the link with the basemap shown and the layers, in the shared format", () => {
    const { controller, services } = testController();
    controller.layersChanged({ enabled: [], controls: {} });
    controller.layersChanged({
      enabled: ["quakes"],
      controls: { quakes: { range: "7d" } },
    });
    controller.viewChanged(MOVED);
    const written = services.fakes.url.writes.at(-1);
    expect(written).toEqual({
      view: MOVED,
      basemapId: "bright",
      layers: { enabled: ["quakes"], controls: { quakes: { range: "7d" } } },
    });
    expect(serializeUrlHash(written ?? {})).toBe(
      "#map=11.00/-33.90000/18.40000&basemap=bright&layers=quakes&quakes.range=7d",
    );
  });

  it("keeps the link's layers in the address as the map moves before they are reported", () => {
    const layers = { enabled: ["a", "b"], controls: {} };
    const { controller, services } = testController({ link: { layers } });
    controller.viewChanged(MOVED);
    expect(services.fakes.url.writes.at(-1)?.layers).toEqual(layers);
  });

  it("does not write for the first report of the layers, then writes each change", () => {
    const { controller, services } = testController();
    const first = { enabled: [], controls: {} };
    controller.layersChanged(first);
    controller.layersChanged(first);
    expect(services.fakes.url.writes).toEqual([]);
    controller.layersChanged({ enabled: ["a"], controls: { a: {} } });
    expect(services.fakes.url.writes).toHaveLength(1);
  });

  it("says what a link to the map holds before the map has moved, and after, without writing it", () => {
    const layers = { enabled: ["a"], controls: {} };
    const { controller, services } = testController({
      services: withSettings({ lastView: SAVED }),
      link: { layers },
    });
    expect(controller.linkState()).toEqual({
      view: SAVED,
      basemapId: "bright",
      layers,
    });
    expect(services.fakes.url.writes).toEqual([]);
    controller.viewChanged(MOVED);
    expect(controller.linkState().view).toEqual(MOVED);
  });

  it("saves the last view after a quiet spell, once", () => {
    const { controller, services } = testController();
    controller.viewChanged(PAGE_VIEW);
    vi.advanceTimersByTime(SAVE_VIEW_DELAY_MS - 1);
    controller.viewChanged(MOVED);
    vi.advanceTimersByTime(SAVE_VIEW_DELAY_MS - 1);
    expect(services.settings.get().lastView).toBeNull();
    vi.advanceTimersByTime(1);
    expect(services.settings.get().lastView).toEqual({
      center: { lat: -33.9, lng: 18.4 },
      zoom: 11,
      bearing: 0,
    });
    expect(SAVE_VIEW_DELAY_MS).toBe(1000);
  });

  it("saves a view still waiting when it is disposed, and leaves no timer", () => {
    const { controller, services } = testController();
    controller.viewChanged(MOVED);
    controller.dispose();
    expect(services.settings.get().lastView).toEqual(MOVED);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("the store", () => {
  it("returns the same state until something changes, and tells each listener once per change", () => {
    const { controller, services } = testController();
    const listener = vi.fn();
    controller.subscribe(listener);
    const before = controller.getState();
    services.settings.set({ units: "imperial" });
    controller.escape();
    expect(controller.getState()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
    controller.toggleSettings();
    expect(controller.getState()).not.toBe(before);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("never calls a listener while it subscribes, even after the services have changed", () => {
    const { controller, services } = testController();
    services.fakes.theme.setSystemTheme("dark");
    const listener = vi.fn(() => {
      throw new Error("a listener that throws");
    });
    const unsubscribe = controller.subscribe(listener);
    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
    controller.toggleSettings();
    expect(listener).not.toHaveBeenCalled();
  });

  it("takes no more subscriptions to the services for a listener, and releases its own when disposed", () => {
    const services = createFakeServices();
    let held = 0;
    const counted =
      <Listener>(subscribe: (listener: Listener) => () => void) =>
      (listener: Listener) => {
        held += 1;
        const release = subscribe(listener);
        return () => {
          held -= 1;
          release();
        };
      };
    const { settings, theme } = services.fakes;
    const toSettings = settings.subscribe.bind(settings);
    const toTheme = theme.subscribe.bind(theme);
    vi.spyOn(settings, "subscribe").mockImplementation(counted(toSettings));
    vi.spyOn(theme, "subscribe").mockImplementation(counted(toTheme));
    const { controller } = testController({ services });
    expect(held).toBe(2);
    controller.subscribe(() => {})();
    expect(held).toBe(2);
    controller.dispose();
    expect(held).toBe(0);
  });

  it("keeps two controllers apart", () => {
    const first = testController();
    const second = testController();
    first.controller.toggleDraw();
    first.controller.dropPin({ lat: 1, lng: 1 });
    first.controller.setPageBasemap("dark");
    expect(second.controller.getState()).toMatchObject({
      drawing: false,
      pin: null,
      basemapId: "bright",
    });
    expect(second.services.fakes.url.writes).toEqual([]);
  });
});
