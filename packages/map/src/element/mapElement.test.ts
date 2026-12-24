// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  FakeMessageCatalog,
  type MessageStore,
  SAMPLE_TILE_LAYER,
  type SearchProvider,
  type Services,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElementClass } from "./createElementClass";
import { defineElement as defineDrawing } from "./defineElement";
import { harness, mount } from "./elementTestHarness";
import type { ElementMount, MapCairnMapElement } from "./elementTypes";
import { MapCairnError } from "./MapCairnError";
import type { HostSlots } from "./mount";
import { NO_LAYERS } from "./stores";
import type { MapCairnOptions, MapHandle } from "./types";

let names = 0;

/** A few providers as `services`, which a definition with defaults of its own takes. */
const some = (providers: Partial<Services>) => providers as Services;

/** A definition that draws at once over `mountFn`, as one with defaults of its own does. */
const drawing = (mountFn: ElementMount) => ({
  definition: "a test",
  waitsForServices: false,
  mount: mountFn,
});

/** A message store that holds English and loads nothing, for a page that made its own. */
function fakeMessageStore(): MessageStore {
  const state = {
    messages: new FakeMessageCatalog(),
    failed: null,
    retrying: false,
  };
  return {
    getState: () => state,
    getInitialState: () => state,
    subscribe: () => () => undefined,
    retry: () => undefined,
  };
}

/** What a stand-in handle holds for the layer store: no map, so no layers. */
const NO_LAYER_STORE = {
  layersState: { getState: () => NO_LAYERS, subscribe: () => () => {} },
};

const defineElement = (name: string, mountFn: ElementMount) =>
  defineDrawing(name, drawing(mountFn));

/** What a test can see of the element it made. */
interface Setup {
  readonly name: string;
  readonly mountFn: ReturnType<typeof vi.fn>;
  readonly handles: MapHandle[];
  readonly options: MapCairnOptions[];
  readonly adapters: ReturnType<typeof harness>["adapters"];
}

/** Defines an element under a fresh name that mounts with the fake engine. */
function setup(): Setup {
  names += 1;
  const name = `test-map-${names}`;
  const tools = harness();
  const handles: MapHandle[] = [];
  const options: MapCairnOptions[] = [];
  const mountFn = vi.fn(
    (element: HTMLElement, given: MapCairnOptions, slots?: HostSlots) => {
      options.push(given);
      const handle = mount(element, given, tools.dependencies, slots);
      vi.spyOn(handle, "setView");
      vi.spyOn(handle, "update");
      vi.spyOn(handle, "destroy");
      handles.push(handle);
      return handle;
    },
  );
  defineElement(name, mountFn);
  return { name, mountFn, handles, options, adapters: tools.adapters };
}

const elements: HTMLElement[] = [];

function make(
  { name }: Setup,
  attributes: Record<string, string> = {},
): MapCairnMapElement {
  const element = document.createElement(name) as MapCairnMapElement;
  element.getBoundingClientRect = () =>
    ({ height: 300, width: 400 }) as DOMRect;
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }
  elements.push(element);
  return element;
}

/** Lets every microtask the element queued run, however deep: a macrotask starts only when none is left. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

afterEach(() => {
  for (const element of elements.splice(0)) {
    element.remove();
  }
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("defining the element", () => {
  it("defines once however often it is asked, and answers with the class", () => {
    const first = defineElement("test-twice", vi.fn());
    const second = defineElement("test-twice", vi.fn());
    expect(first).toBeDefined();
    expect(second).toBe(customElements.get("test-twice"));
    expect(second).toBe(first);
  });

  it("refuses a name another element has, naming the fix, and the names the platform keeps", () => {
    customElements.define("test-taken", class extends HTMLElement {});
    expect(() => defineElement("test-taken", vi.fn())).toThrow(
      /already used by another element.*different name/,
    );
    for (const name of [
      "annotation-xml",
      "color-profile",
      "font-face",
      "font-face-src",
      "font-face-uri",
      "font-face-format",
      "font-face-name",
      "missing-glyph",
    ]) {
      expect(() => defineElement(name, vi.fn())).toThrow(/reserved/);
    }
  });

  it("says what is wrong with a name that is not a custom element name", () => {
    for (const name of ["map", "My-Map", "my map"]) {
      expect(() => defineElement(name, vi.fn())).toThrow(MapCairnError);
    }
    expect(() => defineElement("map", vi.fn())).toThrow(/hyphen/);
  });
});

describe("an element that exists before it is defined", () => {
  it("keeps the properties and attributes it was given, and mounts once when it is defined", async () => {
    names += 1;
    const name = `test-late-${names}`;
    const element = document.createElement(name) as MapCairnMapElement;
    const search: SearchProvider = {
      search: async () => [],
      reverse: async () => null,
    };
    element.getBoundingClientRect = () =>
      ({ height: 300, width: 400 }) as DOMRect;
    element.setAttribute("tools", "search");
    element.setAttribute("label", "Depots");
    element.services = some({ search });
    element.layers = [];
    document.body.append(element);
    await settle();
    const tools = harness();
    const options: MapCairnOptions[] = [];
    defineElement(name, (host, given) => {
      options.push(given);
      return mount(host, given, tools.dependencies);
    });
    await settle();
    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({
      services: { search },
      layers: [],
      tools: ["search"],
      label: "Depots",
    });
    expect(Object.hasOwn(element, "services")).toBe(false);
  });
});

describe("an element upgraded with a view set before it was defined", () => {
  it("starts at that view, which came after the attributes in the page's markup", async () => {
    names += 1;
    const name = `test-order-${names}`;
    const element = document.createElement(name) as MapCairnMapElement;
    element.getBoundingClientRect = () =>
      ({ height: 300, width: 400 }) as DOMRect;
    element.setAttribute("zoom", "3");
    element.view = { center: { lat: 1, lng: 2 }, zoom: 8, bearing: 0 };
    (element as unknown as { map: string }).map = "mine";
    document.body.append(element);
    const tools = harness();
    const options: MapCairnOptions[] = [];
    const Base = createElementClass(
      drawing((host, given) => {
        options.push(given);
        return mount(host, given, tools.dependencies);
      }),
    );
    // A browser reports each attribute the element has to the upgraded element,
    // after its constructor and before it connects. The test DOM does not, so
    // this class does it, in that order.
    class Upgraded extends Base {
      constructor() {
        super();
        for (const attribute of this.getAttributeNames()) {
          (
            this as unknown as {
              attributeChangedCallback(
                name: string,
                before: null,
                value: string | null,
              ): void;
            }
          ).attributeChangedCallback(
            attribute,
            null,
            this.getAttribute(attribute),
          );
        }
      }
    }
    customElements.define(name, Upgraded);
    await settle();
    expect(options[0]?.view?.zoom).toBe(8);
    expect(element.map).not.toBe("mine");
    expect(Object.hasOwn(element, "map")).toBe(false);
  });

  it("keeps the basemaps and languages it was given", async () => {
    names += 1;
    const name = `test-early-${names}`;
    const element = document.createElement(name) as MapCairnMapElement;
    const basemaps = [{ id: "x" }] as never;
    const languages = [{ tag: "af", label: "Afrikaans", messages: {} }];
    element.basemaps = basemaps;
    element.languages = languages;
    document.body.append(element);
    const options: MapCairnOptions[] = [];
    const stub = {
      ...NO_LAYER_STORE,
      ready: Promise.resolve(),
      getView: () => ({ center: { lat: 0, lng: 0 }, zoom: 1, bearing: 0 }),
      on: () => () => {},
      destroy: () => {},
    } as unknown as MapHandle;
    defineElement(name, (_host, given) => {
      options.push(given);
      return stub;
    });
    await settle();
    expect(Object.hasOwn(element, "basemaps")).toBe(false);
    expect(Object.hasOwn(element, "languages")).toBe(false);
    expect(options[0]?.basemaps).toEqual(basemaps);
    expect(options[0]?.languages).toEqual(languages);
  });
});

describe("a bare element", () => {
  it("draws a map in itself with no option passed, and replaces what it held", async () => {
    const test = setup();
    const element = make(test);
    element.append("Your browser could not draw this map.");
    document.body.append(element);
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(1);
    expect(test.mountFn.mock.calls[0]?.[0]).toBe(element);
    expect(test.options[0]).toEqual({});
    await element.map?.ready;
    expect(element.textContent).not.toContain("could not draw");
    expect(element.querySelector("[data-map-host]")).not.toBeNull();
  });

  it("holds its handle in map, and nothing before it has mounted", async () => {
    const test = setup();
    const element = make(test);
    expect(element.map).toBeUndefined();
    document.body.append(element);
    expect(element.map).toBeUndefined();
    await settle();
    expect(element.map).toBe(test.handles[0]);
  });

  it("writes nothing it was given back to an attribute", async () => {
    const test = setup();
    const element = make(test, { latitude: "10", zoom: "4" });
    document.body.append(element);
    await settle();
    await element.map?.ready;
    element.map?.setView({ zoom: 9 }, { animate: false });
    element.view = { center: { lat: 1, lng: 2 }, zoom: 3, bearing: 0 };
    expect(element.getAttribute("latitude")).toBe("10");
    expect(element.getAttribute("zoom")).toBe("4");
    expect(element.hasAttribute("longitude")).toBe(false);
    expect(element.hasAttribute("bearing")).toBe(false);
    expect(element.hasAttribute("basemap")).toBe(false);
  });
});

describe("attributes read when the element connects", () => {
  it("passes the label, language, tools, basemap, theme and view to the map", async () => {
    const test = setup();
    const element = make(test, {
      label: "Depots",
      language: "en-US",
      tools: "draw  settings",
      basemap: "dark",
      theme: "dark",
      latitude: "-33.9",
      longitude: "18.4",
      zoom: "9",
      bearing: "90",
    });
    document.body.append(element);
    await settle();
    expect(test.options[0]).toEqual({
      label: "Depots",
      language: "en-US",
      tools: ["draw", "settings"],
      basemap: "dark",
      theme: "dark",
      view: { center: { lat: -33.9, lng: 18.4 }, zoom: 9, bearing: 90 },
    });
  });

  it("fills a view from the world view when only part of it is given", async () => {
    const test = setup();
    const element = make(test, { zoom: "7" });
    document.body.append(element);
    await settle();
    expect(test.options[0]?.view).toEqual({
      center: { lat: 20, lng: 0 },
      zoom: 7,
      bearing: 0,
    });
  });

  it("reports an unusable value as mapcairn-error and does not throw", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const test = setup();
    const element = make(test, { tools: "warp-drive" });
    const seen = vi.fn();
    element.addEventListener("mapcairn-error", seen);
    document.body.append(element);
    await settle();
    expect(seen).toHaveBeenCalledTimes(1);
    const error = seen.mock.calls[0]?.[0].detail as MapCairnError;
    expect(error).toBeInstanceOf(MapCairnError);
    expect(error.message).toContain('"warp-drive" is not a tool');
    expect(console.error).toHaveBeenCalledWith(error.message);
    expect(element.map).toBeUndefined();
  });
});

describe("attributes that change after the map is drawn", () => {
  async function drawn(attributes: Record<string, string> = {}) {
    const test = setup();
    const element = make(test, attributes);
    document.body.append(element);
    await settle();
    await element.map?.ready;
    return { test, element, handle: test.handles[0] as MapHandle };
  }

  it("moves the map when a view attribute changes, keeping the rest of the view", async () => {
    const { element, handle } = await drawn({
      latitude: "10",
      longitude: "20",
    });
    element.setAttribute("zoom", "6");
    await settle();
    expect(handle.setView).toHaveBeenCalledWith({
      center: { lat: 10, lng: 20 },
      zoom: 6,
      bearing: 0,
    });
    element.setAttribute("latitude", "11");
    await settle();
    expect(handle.setView).toHaveBeenLastCalledWith({
      center: { lat: 11, lng: 20 },
      zoom: 6,
      bearing: 0,
    });
  });

  it("does nothing for a view the map already has", async () => {
    const { element, handle } = await drawn({
      latitude: "10",
      longitude: "20",
    });
    element.setAttribute("latitude", "10");
    await settle();
    expect(handle.setView).not.toHaveBeenCalled();
  });

  it("changes the basemap and the theme, and treats a removed theme as the system's", async () => {
    const { element, handle } = await drawn({ theme: "dark" });
    element.setAttribute("basemap", "osm");
    await settle();
    expect(handle.update).toHaveBeenLastCalledWith({ basemap: "osm" });
    element.setAttribute("theme", "light");
    expect(handle.update).toHaveBeenLastCalledWith({ theme: "light" });
    element.removeAttribute("theme");
    expect(handle.update).toHaveBeenLastCalledWith({ theme: "system" });
  });

  it("leaves a removed basemap as it is", async () => {
    const { element, handle } = await drawn({ basemap: "dark" });
    element.removeAttribute("basemap");
    await settle();
    expect(handle.update).not.toHaveBeenCalled();
    // Nor one written and removed again within a tick.
    element.setAttribute("basemap", "osm");
    element.removeAttribute("basemap");
    await settle();
    expect(handle.update).not.toHaveBeenCalled();
  });

  it.each([
    ["label", "Other"],
    ["language", "en-US"],
    ["tools", "draw"],
  ])("draws the map again when only %s changes", async (attribute, value) => {
    const { test, handle, element } = await drawn();
    element.setAttribute(attribute, value);
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(2);
    expect(handle.destroy).toHaveBeenCalledTimes(1);
  });

  it("draws the map again once when label, language and tools change in one tick, and not when set to what they were", async () => {
    const { test, element } = await drawn({ label: "One" });
    element.setAttribute("label", "One");
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(1);
    element.setAttribute("label", "Other");
    element.setAttribute("language", "en-US");
    element.setAttribute("tools", "draw");
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(2);
    expect(test.options[1]).toMatchObject({
      label: "Other",
      language: "en-US",
      tools: ["draw"],
    });
  });

  it("tries again when an attribute changes after the map could not be drawn", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const test = setup();
    const element = make(test, { basemap: "nowhere" });
    document.body.append(element);
    await settle();
    expect(element.map).toBeUndefined();
    element.setAttribute("basemap", "dark");
    await settle();
    expect(element.map).toBeDefined();
    expect(test.mountFn).toHaveBeenCalledTimes(2);
  });

  it("does not move the map for a view attribute written the same way again", async () => {
    const { element, handle } = await drawn({ latitude: "10" });
    element.setAttribute("latitude", "10.0");
    await settle();
    expect(handle.setView).not.toHaveBeenCalled();
  });

  it("reports a view attribute that is not a number, and keeps the map where it is", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { element, handle } = await drawn();
    const seen = vi.fn();
    element.addEventListener("mapcairn-error", seen);
    element.setAttribute("zoom", "far");
    expect(handle.setView).not.toHaveBeenCalled();
    const error = seen.mock.calls[0]?.[0].detail as MapCairnError;
    expect(error.message).toBe(
      'The zoom attribute must be a number, for example zoom="5".',
    );
  });

  it("reports a basemap the map does not offer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { element } = await drawn();
    const seen = vi.fn();
    element.addEventListener("mapcairn-error", seen);
    element.setAttribute("basemap", "nowhere");
    await settle();
    expect(seen).toHaveBeenCalledTimes(1);
  });
});

/** An element over a handle that reports a view that never changes, as an engine that moves late does, and records what it is asked. */
function lagging() {
  names += 1;
  const name = `test-lag-${names}`;
  const listeners = new Map<string, (payload: unknown) => void>();
  const asked: unknown[] = [];
  const stale = { center: { lat: 0, lng: 0 }, zoom: 1, bearing: 0 };
  const stub = {
    ...NO_LAYER_STORE,
    ready: new Promise<void>(() => {}),
    getView: () => stale,
    setView: (view: unknown) => asked.push(view),
    update: () => {},
    destroy: () => listeners.clear(),
    on: (type: string, listener: (payload: unknown) => void) => {
      listeners.set(type, listener);
      return () => listeners.delete(type);
    },
  } as unknown as MapHandle;
  defineElement(name, () => stub);
  const element = document.createElement(name) as MapCairnMapElement;
  document.body.append(element);
  return { element, asked, listeners, handle: stub };
}

describe("view attributes written one after another", () => {
  it("move the map once, with both, when they change in one tick", async () => {
    const { element, asked } = lagging();
    await settle();
    element.setAttribute("latitude", "10");
    element.setAttribute("longitude", "20");
    await settle();
    expect(asked).toEqual([
      { center: { lat: 10, lng: 20 }, zoom: 1, bearing: 0 },
    ]);
  });

  it("keep the first when the engine has not moved yet by the time the second changes", async () => {
    const { element, asked } = lagging();
    await settle();
    element.setAttribute("latitude", "10");
    await settle();
    element.setAttribute("longitude", "20");
    await settle();
    expect(asked.at(-1)).toEqual({
      center: { lat: 10, lng: 20 },
      zoom: 1,
      bearing: 0,
    });
  });

  it("start from where the person left the map, not from where the element last asked", async () => {
    const { element, asked, listeners } = lagging();
    await settle();
    element.setAttribute("latitude", "10");
    await settle();
    listeners.get("viewChange")?.({
      center: { lat: 5, lng: 6 },
      zoom: 3,
      bearing: 0,
    });
    element.setAttribute("zoom", "9");
    await settle();
    expect(asked.at(-1)).toEqual({
      center: { lat: 5, lng: 6 },
      zoom: 9,
      bearing: 0,
    });
  });

  it("take a view property and an attribute written in one tick as one move, the later one winning", async () => {
    const { element, asked } = lagging();
    await settle();
    element.setAttribute("zoom", "4");
    element.view = { center: { lat: 1, lng: 2 }, zoom: 8, bearing: 0 };
    element.setAttribute("bearing", "90");
    await settle();
    expect(asked).toEqual([
      { center: { lat: 1, lng: 2 }, zoom: 8, bearing: 90 },
    ]);
  });
});

describe("a view the map has not reported when it is drawn again", () => {
  it("is asked of the new map, which may start on a saved one", async () => {
    const { element, asked } = lagging();
    await settle();
    const view = { center: { lat: 50, lng: 5 }, zoom: 9, bearing: 0 };
    element.view = view;
    await settle();
    element.label = "later";
    await settle();
    expect(asked).toEqual([view, view]);
  });

  it("is not asked again when the map jumped to the nearest view it can show", async () => {
    const { element, asked, handle, listeners } = lagging();
    await settle();
    handle.setView = (given) => {
      asked.push(given);
      listeners.get("viewChange")?.({ ...given, zoom: 22 });
    };
    const view = { center: { lat: 50, lng: 5 }, zoom: 30, bearing: 0 };
    element.view = view;
    await settle();
    element.label = "later";
    await settle();
    expect(asked).toEqual([view]);
  });

  it("is not asked again once the map has reported where it is", async () => {
    const { element, asked, listeners } = lagging();
    await settle();
    const view = { center: { lat: 50, lng: 5 }, zoom: 9, bearing: 0 };
    element.view = view;
    await settle();
    listeners.get("viewChange")?.({ ...view, zoom: 4 });
    element.label = "later";
    await settle();
    expect(asked).toEqual([view]);
  });
});

describe("view attributes with the real map", () => {
  it("keep both when latitude and longitude change in separate ticks before the engine is ready", async () => {
    const test = setup();
    const element = make(test);
    document.body.append(element);
    await settle();
    element.setAttribute("latitude", "10");
    await settle();
    element.setAttribute("longitude", "20");
    await settle();
    await element.map?.ready;
    await vi.waitFor(() =>
      expect(element.map?.getView().center).toEqual({ lat: 10, lng: 20 }),
    );
  });
});

describe("the view property and the view attributes", () => {
  it("takes the latest write before the map is drawn, whichever it came from", async () => {
    const test = setup();
    const element = make(test, { zoom: "3", latitude: "5" });
    element.view = { center: { lat: 40, lng: 41 }, zoom: 8, bearing: 10 };
    element.setAttribute("zoom", "9");
    document.body.append(element);
    await settle();
    expect(test.options[0]?.view).toEqual({
      center: { lat: 40, lng: 41 },
      zoom: 9,
      bearing: 10,
    });
  });

  it("lets the property win over an earlier attribute", async () => {
    const test = setup();
    const element = make(test, { zoom: "3" });
    element.view = { center: { lat: 1, lng: 2 }, zoom: 8, bearing: 0 };
    document.body.append(element);
    await settle();
    expect(test.options[0]?.view?.zoom).toBe(8);
  });

  it("moves a drawn map, and reads back the view the map has", async () => {
    const test = setup();
    const element = make(test);
    document.body.append(element);
    await settle();
    await element.map?.ready;
    element.view = { center: { lat: 3, lng: 4 }, zoom: 5, bearing: 6 };
    await settle();
    expect(test.handles[0]?.setView).toHaveBeenCalledWith({
      center: { lat: 3, lng: 4 },
      zoom: 5,
      bearing: 6,
    });
    expect(element.view).toEqual(test.handles[0]?.getView());
  });
});

describe("data properties", () => {
  const search: SearchProvider = {
    search: async () => [],
    reverse: async () => null,
  };

  it("mount once with everything set before or in the tick of connecting", async () => {
    const test = setup();
    const element = make(test, { tools: "search" });
    element.services = some({ search });
    document.body.append(element);
    element.layers = [];
    element.basemaps = undefined;
    element.languages = [];
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(1);
    expect(test.options[0]).toMatchObject({
      services: { search },
      layers: [],
      languages: [],
      tools: ["search"],
    });
  });

  it("hand a message store the page made to the map, kept as the same store, and draw again for another", async () => {
    const test = setup();
    const element = make(test);
    const store = fakeMessageStore();
    element.messageStore = store;
    document.body.append(element);
    await settle();
    expect(test.options[0]?.messageStore).toBe(store);
    expect(element.messageStore).toBe(store);

    element.messageStore = store;
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(1);

    element.messageStore = fakeMessageStore();
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(2);

    (element as unknown as { messageStore: null }).messageStore = null;
    await settle();
    expect(test.options[2]).not.toHaveProperty("messageStore");
    expect(element.messageStore).toBeUndefined();
  });

  it("mount again once, however many are set in one tick, at the view the map has", async () => {
    const test = setup();
    const element = make(test);
    document.body.append(element);
    await settle();
    await element.map?.ready;
    element.map?.setView({ zoom: 6 }, { animate: false });
    await vi.waitFor(() => expect(element.view?.zoom).toBe(6));
    element.services = some({ search });
    element.layers = [];
    element.languages = [];
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(2);
    expect(test.handles[0]?.destroy).toHaveBeenCalledTimes(1);
    expect(test.options[1]?.view?.zoom).toBe(6);
    expect(test.options[1]?.services).toEqual({ search });
  });

  it("try again after a mount failed, once the page changes what it gave", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    names += 1;
    const name = `test-retry-${names}`;
    const stub = {
      ...NO_LAYER_STORE,
      ready: Promise.resolve(),
      getView: () => ({ center: { lat: 0, lng: 0 }, zoom: 1, bearing: 0 }),
      on: () => () => {},
      destroy: () => {},
    } as unknown as MapHandle;
    const mountFn = vi.fn((_element: HTMLElement, options: MapCairnOptions) => {
      if (options.services === undefined) {
        throw new MapCairnError("invalid-option", "Pass services.");
      }
      return stub;
    });
    defineElement(name, mountFn);
    const element = document.createElement(name) as MapCairnMapElement;
    document.body.append(element);
    await settle();
    expect(element.map).toBeUndefined();
    element.services = some({ search });
    await settle();
    expect(element.map).toBe(stub);
    expect(mountFn).toHaveBeenCalledTimes(2);
  });

  it("do not mount an element that is not in the page", async () => {
    const test = setup();
    const element = make(test);
    element.services = some({ search });
    await settle();
    expect(test.mountFn).not.toHaveBeenCalled();
  });

  it("do nothing when an equal value is built again, so a render that makes new objects does not draw the map again", async () => {
    const test = setup();
    const element = make(test);
    element.services = some({ search });
    element.layers = [{ ...SAMPLE_TILE_LAYER }];
    element.languages = [{ tag: "af", label: "Afrikaans", messages: {} }];
    document.body.append(element);
    await settle();
    element.services = some({ search });
    element.layers = [{ ...SAMPLE_TILE_LAYER }];
    element.languages = [{ tag: "af", label: "Afrikaans", messages: {} }];
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(1);
    element.layers = [{ ...SAMPLE_TILE_LAYER, id: "another" }];
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(2);
  });

  it("do nothing when the same value is set again, so a re-render does not draw the map again", async () => {
    const test = setup();
    const element = make(test);
    const services = some({ search });
    const layers: MapCairnOptions["layers"] = [];
    element.services = services;
    element.layers = layers;
    document.body.append(element);
    await settle();
    element.services = services;
    element.layers = layers;
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(1);
  });

  it("read back what was set", () => {
    const test = setup();
    const element = make(test);
    element.services = some({ search });
    element.layers = [];
    element.basemaps = [];
    element.languages = [];
    expect(element.services).toEqual({ search });
    expect(element.layers).toEqual([]);
    expect(element.basemaps).toEqual([]);
    expect(element.languages).toEqual([]);
  });
});

describe("leaving and returning", () => {
  it("removes the map when the element leaves the page, in a microtask", async () => {
    const test = setup();
    const element = make(test);
    document.body.append(element);
    await settle();
    await element.map?.ready;
    element.remove();
    expect(test.handles[0]?.destroy).not.toHaveBeenCalled();
    await settle();
    expect(test.handles[0]?.destroy).toHaveBeenCalledTimes(1);
    expect(element.map).toBeUndefined();
    expect(element.childElementCount).toBe(0);
    expect(element.hasAttribute("data-mapcairn")).toBe(false);
  });

  it("keeps the map when the element is moved in one tick", async () => {
    const test = setup();
    const element = make(test);
    const other = document.createElement("div");
    document.body.append(element, other);
    await settle();
    await element.map?.ready;
    other.append(element);
    await settle();
    expect(test.handles[0]?.destroy).not.toHaveBeenCalled();
    expect(test.mountFn).toHaveBeenCalledTimes(1);
    expect(element.map).toBe(test.handles[0]);
  });

  it("draws again when a property is set while it is out of the page for less than a tick", async () => {
    const test = setup();
    const element = make(test);
    element.label = "Old";
    document.body.append(element);
    await settle();
    await element.map?.ready;
    element.remove();
    element.label = "New";
    document.body.append(element);
    await settle();
    expect(test.options.at(-1)?.label).toBe("New");
    expect(test.mountFn).toHaveBeenCalledTimes(2);
  });

  it("draws again at the view it left, when it comes back later", async () => {
    const test = setup();
    const element = make(test, { zoom: "3" });
    document.body.append(element);
    await settle();
    await element.map?.ready;
    element.map?.setView({ zoom: 8 }, { animate: false });
    await vi.waitFor(() => expect(element.map?.getView().zoom).toBe(8));
    element.remove();
    await settle();
    document.body.append(element);
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(2);
    expect(test.options[1]?.view?.zoom).toBe(8);
  });

  it("does not mount a map for an element removed in the tick it was added", async () => {
    const test = setup();
    const element = make(test);
    document.body.append(element);
    element.remove();
    await settle();
    expect(test.mountFn).not.toHaveBeenCalled();
  });
});

describe("events", () => {
  /** An element over a handle that only records who listens, so a test can send each event itself. */
  function listening() {
    names += 1;
    const name = `test-events-${names}`;
    const listeners = new Map<string, (payload: unknown) => void>();
    const stub = {
      ...NO_LAYER_STORE,
      ready: Promise.resolve(),
      getView: () => ({ center: { lat: 0, lng: 0 }, zoom: 1, bearing: 0 }),
      setView: () => {},
      update: () => {},
      destroy: () => listeners.clear(),
      on: (type: string, listener: (payload: unknown) => void) => {
        listeners.set(type, listener);
        return () => listeners.delete(type);
      },
    } as unknown as MapHandle;
    defineElement(name, () => stub);
    const element = document.createElement(name) as MapCairnMapElement;
    const parent = document.createElement("section");
    document.body.append(parent);
    parent.append(element);
    return { element, parent, listeners };
  }

  it("sends each map event under its own name, bubbling and composed, with the payload in detail", async () => {
    const { parent, listeners } = listening();
    await settle();
    const pairs: [string, string, unknown][] = [
      ["viewChange", "mapcairn-view-change", { zoom: 3 }],
      ["click", "mapcairn-click", { lat: 5, lng: 6 }],
      ["featureClick", "mapcairn-feature-click", { layerId: "a" }],
      ["error", "mapcairn-error", new Error("engine")],
      ["noticeAction", "mapcairn-notice-action", { notice: "engine" }],
    ];
    for (const [type, eventName, payload] of pairs) {
      const seen = vi.fn();
      parent.addEventListener(eventName, seen);
      listeners.get(type)?.(payload);
      expect(seen, eventName).toHaveBeenCalledTimes(1);
      const event = seen.mock.calls[0]?.[0] as CustomEvent;
      expect(event).toBeInstanceOf(CustomEvent);
      expect(event.detail).toBe(payload);
      expect(event.bubbles).toBe(true);
      expect(event.composed).toBe(true);
    }
  });

  it("forwards what the real map reports", async () => {
    const test = setup();
    const element = make(test);
    document.body.append(element);
    await settle();
    await element.map?.ready;
    const moved = vi.fn();
    const clicked = vi.fn();
    element.addEventListener("mapcairn-view-change", moved);
    element.addEventListener("mapcairn-click", clicked);
    test.adapters[0]?.setView({ zoom: 6 });
    test.adapters[0]?.simulateClick({ lat: 3, lng: 4 });
    await vi.waitFor(() => expect(moved).toHaveBeenCalled());
    expect(moved.mock.calls.at(-1)?.[0].detail.zoom).toBe(6);
    expect(clicked.mock.calls[0]?.[0].detail).toEqual({ lat: 3, lng: 4 });
  });

  it("stops sending when the element leaves the page", async () => {
    const { element, listeners } = listening();
    await settle();
    const seen = vi.fn();
    element.addEventListener("mapcairn-click", seen);
    element.remove();
    await settle();
    expect(listeners.has("click")).toBe(false);
  });
});

describe("errors", () => {
  it("sends the page's own mistake to a listener above the element, bubbling and composed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const test = setup();
    const section = document.createElement("section");
    const element = make(test, { tools: "warp-drive" });
    section.append(element);
    const seen = vi.fn();
    section.addEventListener("mapcairn-error", seen);
    document.body.append(section);
    await settle();
    expect(seen).toHaveBeenCalledTimes(1);
    const event = seen.mock.calls[0]?.[0] as CustomEvent;
    expect(event.bubbles).toBe(true);
    expect(event.composed).toBe(true);
  });

  it("logs an engine error the map reports, as well as sending it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { element, listeners } = lagging();
    await settle();
    const seen = vi.fn();
    element.addEventListener("mapcairn-error", seen);
    const error = new MapCairnError("invalid-option", "A layer was left out.");
    listeners.get("error")?.(error);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledWith("A layer was left out.");
  });
});

describe("two elements on one page", () => {
  it("keep their own views, and removing one leaves the other drawing", async () => {
    const test = setup();
    const first = make(test, { label: "First", zoom: "3" });
    const second = make(test, { label: "Second", zoom: "5" });
    document.body.append(first, second);
    await settle();
    await Promise.all([first.map?.ready, second.map?.ready]);
    first.map?.setView({ zoom: 7 }, { animate: false });
    await vi.waitFor(() => expect(first.map?.getView().zoom).toBe(7));
    expect(second.map?.getView().zoom).toBe(5);
    first.remove();
    await settle();
    expect(first.childElementCount).toBe(0);
    expect(second.querySelector("[data-map-host]")).not.toBeNull();
    expect(second.map).toBeDefined();
  });
});

describe("the page structure and the brand container", () => {
  it("passes region-id and main-landmark to the map, and nothing when they are absent", async () => {
    const test = setup();
    const bare = make(test);
    const given = make(test, { "region-id": "map", "main-landmark": "" });
    document.body.append(bare, given);
    await settle();
    expect(test.options[0]).toEqual({});
    expect(test.options[1]).toEqual({ regionId: "map", mainLandmark: true });
  });

  it("reads and writes them as properties, which are the attributes", () => {
    const element = make(setup());
    expect(element.regionId).toBeUndefined();
    expect(element.mainLandmark).toBe(false);
    element.regionId = "map";
    element.mainLandmark = true;
    expect(element.getAttribute("region-id")).toBe("map");
    expect(element.hasAttribute("main-landmark")).toBe(true);
    element.regionId = undefined;
    element.mainLandmark = false;
    expect(element.hasAttribute("region-id")).toBe(false);
    expect(element.hasAttribute("main-landmark")).toBe(false);
  });

  it("takes undefined and null as none, as a framework sets them, and anything else as text", () => {
    const element = make(setup());
    for (const none of [undefined, null, false, 0]) {
      element.mainLandmark = none as unknown as boolean;
      expect(element.hasAttribute("main-landmark")).toBe(false);
    }
    element.mainLandmark = "yes" as unknown as boolean;
    expect(element.hasAttribute("main-landmark")).toBe(false);
    element.mainLandmark = true;
    element.mainLandmark = undefined as unknown as boolean;
    expect(element.hasAttribute("main-landmark")).toBe(false);
    for (const none of [undefined, null]) {
      element.regionId = "map";
      element.regionId = none as unknown as string;
      expect(element.hasAttribute("region-id")).toBe(false);
    }
    element.regionId = 5 as unknown as string;
    expect(element.getAttribute("region-id")).toBe("5");
  });

  it("reports an empty region-id as an error and draws no map", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const test = setup();
    const element = make(test, { "region-id": "" });
    document.body.append(element);
    const seen = vi.fn();
    element.addEventListener("mapcairn-error", seen);
    await settle();
    expect(element.map).toBeUndefined();
    expect(seen).toHaveBeenCalledTimes(1);
    expect(String(seen.mock.calls[0]?.[0].detail.message)).toMatch(/regionId/);
  });

  it("draws the map again when either changes", async () => {
    const test = setup();
    const element = make(test);
    document.body.append(element);
    await settle();
    element.regionId = "map";
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(2);
    element.mainLandmark = true;
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(3);
    expect(test.options[2]).toMatchObject({
      regionId: "map",
      mainLandmark: true,
    });
  });

  it("keeps what an element was given before it was defined", async () => {
    names += 1;
    const name = `test-structure-${names}`;
    const element = document.createElement(name) as MapCairnMapElement;
    element.regionId = "early";
    element.mainLandmark = true;
    document.body.append(element);
    const tools = harness();
    const options: MapCairnOptions[] = [];
    defineElement(name, (host, given) => {
      options.push(given);
      return mount(host, given, tools.dependencies);
    });
    await settle();
    expect(Object.hasOwn(element, "regionId")).toBe(false);
    expect(Object.hasOwn(element, "mainLandmark")).toBe(false);
    expect(options[0]).toMatchObject({ regionId: "early", mainLandmark: true });
  });

  it("makes its brand container once, outside the element, and lends the same node to every map it draws", async () => {
    const test = setup();
    const element = make(test);
    const brand = element.brand;
    expect(brand).toBeInstanceOf(HTMLElement);
    expect(element.contains(brand)).toBe(false);
    brand.append("Depots");
    document.body.append(element);
    await settle();
    element.setAttribute("label", "Other");
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(2);
    const [first, second] = test.mountFn.mock.calls.map((call) => call[2]);
    expect(first).toEqual({ brand, commands: expect.anything() });
    expect(second).toEqual({ brand, commands: expect.anything() });
    expect(second?.commands).toBe(first?.commands);
    expect(element.brand).toBe(brand);
    expect(brand.textContent).toBe("Depots");
  });

  it("does not take a brand set on it as a property", () => {
    const element = make(setup());
    const brand = element.brand;
    expect(() => {
      (element as unknown as { brand: unknown }).brand = document.body;
    }).toThrow(TypeError);
    expect(element.brand).toBe(brand);
  });
});

describe("the words and links a page gives as properties", () => {
  const about = {
    heading: "About",
    text: "Text",
    link: { href: "https://example.org", label: "Source" },
  };

  it("passes each to the map, and nothing for one that was not set", async () => {
    const test = setup();
    const bare = make(test);
    const given = make(test);
    given.notes = { privacy: "Nothing is kept." };
    given.privacyHref = "/privacy";
    given.about = about;
    given.creditsLink = { href: "/about", label: "About" };
    given.engineNotice = { failed: "Failed.", stopped: "Stopped." };
    document.body.append(bare, given);
    await settle();
    expect(test.options[0]).toEqual({});
    expect(test.options[1]).toEqual({
      notes: { privacy: "Nothing is kept." },
      privacyHref: "/privacy",
      about,
      creditsLink: { href: "/about", label: "About" },
      engineNotice: { failed: "Failed.", stopped: "Stopped." },
    });
  });

  it("draws the map again for a change, and not for new objects with the same data", async () => {
    const test = setup();
    const element = make(test);
    element.about = about;
    document.body.append(element);
    await settle();
    element.about = { ...about, link: { ...about.link } };
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(1);
    element.about = { ...about, text: "Other" };
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(2);
    element.about = undefined;
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(3);
    expect(test.options[2]).not.toHaveProperty("about");
  });

  it("draws the map again for a notes, credits link, privacy address or engine notice set after it was drawn", async () => {
    const test = setup();
    const element = make(test);
    document.body.append(element);
    await settle();
    element.notes = { privacy: "Nothing." };
    await settle();
    element.creditsLink = { href: "/about", label: "About" };
    await settle();
    element.privacyHref = "/privacy";
    await settle();
    element.engineNotice = { failed: "Failed.", stopped: "Stopped." };
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(5);
    expect(test.options[4]).toMatchObject({
      notes: { privacy: "Nothing." },
      creditsLink: { href: "/about", label: "About" },
      privacyHref: "/privacy",
      engineNotice: { failed: "Failed.", stopped: "Stopped." },
    });
  });

  it("takes null as none, as a framework sets it, and does not draw the map again for none after none", async () => {
    const test = setup();
    const element = make(test);
    document.body.append(element);
    await settle();
    for (const name of [
      "notes",
      "privacyHref",
      "about",
      "creditsLink",
      "engineNotice",
    ] as const) {
      (element as unknown as Record<string, unknown>)[name] = null;
    }
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(1);
    element.privacyHref = "/privacy";
    await settle();
    (element as unknown as { privacyHref: null }).privacyHref = null;
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(3);
    expect(test.options[2]).not.toHaveProperty("privacyHref");
  });

  it("takes null as none for the data and the view too, and draws with what is left", async () => {
    const test = setup();
    const element = make(test);
    document.body.append(element);
    await settle();
    const given = element as unknown as Record<string, unknown>;
    for (const name of ["basemaps", "layers", "languages", "view"]) {
      given[name] = null;
    }
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(1);
    element.languages = [];
    await settle();
    given.languages = null;
    await settle();
    expect(element.languages).toBeUndefined();
    expect(test.options.at(-1)).not.toHaveProperty("languages");
    expect(element.map).toBeDefined();
  });

  it("takes services set to null as taken away, and draws again when they are back", async () => {
    const test = setup();
    const element = make(test);
    document.body.append(element);
    await settle();
    const { services } = element;
    (element as unknown as { services: null }).services = null;
    await settle();
    expect(element.services).toBeUndefined();
    element.services = services;
    await settle();
    expect(element.map).toBeDefined();
  });

  it("keeps what an element was given before it was defined", async () => {
    names += 1;
    const name = `test-words-${names}`;
    const element = document.createElement(name) as MapCairnMapElement;
    element.notes = { routing: "Early." };
    document.body.append(element);
    const tools = harness();
    const options: MapCairnOptions[] = [];
    defineElement(name, (host, given) => {
      options.push(given);
      return mount(host, given, tools.dependencies);
    });
    await settle();
    expect(Object.hasOwn(element, "notes")).toBe(false);
    expect(options[0]?.notes).toEqual({ routing: "Early." });
  });
});

describe("a tour a page still sets as a property", () => {
  it("is not an option of the map: it is not passed on and does not draw the map again", async () => {
    const test = setup();
    const element = make(test);
    document.body.append(element);
    await settle();
    (element as unknown as { tour: unknown }).tour = { version: 1 };
    await settle();
    expect(test.mountFn).toHaveBeenCalledTimes(1);
    expect(test.options[0]).toEqual({});
  });
});
