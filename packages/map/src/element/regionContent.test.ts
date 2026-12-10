// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  createFormatterRegistry,
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  FakeMapAdapter,
  type MapEditHandle,
  MapEngineError,
  type RouteLeg,
  SAMPLE_FEED_LAYER,
  SAMPLE_TILE_LAYER,
  type ViewState,
} from "@mapcairn/core";
import { parseColour, toHex, tokenValues } from "@mapcairn/theme";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ChromeGeometry } from "../chrome/MapChrome";
import { testMapContext } from "../chrome/MapChrome/chromeTestHarness";
import type { MapEngineState } from "../host/mapEngineSession";
import type { MapRegion } from "../host/mapRegion";
import { createDataLayersHarness, NOW } from "../layers/dataLayersHarness";
import { createDataLayersSession } from "../layers/dataLayersSession";
import { FIT_MAX_ZOOM } from "../layers/reveal";
import type { PrivateElementTags } from "../lit/privateElements";
import { privateElements } from "../lit/privateElements";
import {
  AREA_CASING_LAYER_ID,
  AREA_LAYER_ID,
  ROUTE_CASING_LAYER_ID,
  ROUTE_LAYER_ID,
} from "../tools/Directions/directionsMapBinding";
import type {
  AreaOutcome,
  RouteOutcome,
} from "../tools/Directions/directionsView";
import { createRegionContent, type RegionContentInputs } from "./regionContent";

let tags: PrivateElementTags;

beforeAll(async () => {
  await privateElements.define();
  const defined = privateElements.state();
  if (defined.status !== "ready") {
    throw new Error("The private elements did not load.");
  }
  tags = defined.value;
});

afterEach(() => {
  document.body.replaceChildren();
});

const PHONE: ChromeGeometry = {
  layout: "sheet",
  viewport: { width: 390, height: 800 },
  panelEdge: null,
};
const POINT = { lat: 10, lng: 20 };
const HANDLE: MapEditHandle = {
  id: "shape-1:v:0",
  kind: "vertex",
  position: POINT,
};
const LEG: RouteLeg = {
  type: "Feature",
  geometry: {
    type: "LineString",
    coordinates: [
      [2.3522, 48.8566],
      [2.4, 48.9],
    ],
  },
  properties: { distance: 6000, duration: 600 },
};
const ROUTE: RouteOutcome = {
  kind: "route",
  mode: "drive",
  stops: [
    { id: "a", position: { lat: 48.8566, lng: 2.3522 } },
    { id: "b", position: { lat: 48.9, lng: 2.4 } },
  ],
  legs: [LEG],
  distance: 6000,
  duration: 600,
};
const AREA: AreaOutcome = {
  kind: "area",
  mode: "walk",
  minutes: 10,
  origin: { lat: 48.8566, lng: 2.3522 },
  features: [
    {
      type: "Feature",
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [2.3, 48.8],
            [2.4, 48.8],
            [2.4, 48.9],
            [2.3, 48.8],
          ],
        ],
      },
      properties: { minutes: 10 },
    },
  ],
  size: 1,
};

/** A region whose engine state the test sets, and whose content lands in `container`. */
function stubRegion(adapter: FakeMapAdapter | null) {
  let state: MapEngineState = testMapContext({ adapter });
  const listeners = new Set<() => void>();
  const unmounting = new Set<() => void>();
  const mounting = new Set<() => void>();
  const container = document.createElement("div");
  document.body.append(container);
  const region: MapRegion = {
    session: {
      getSnapshot: () => state,
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    onUserZoom: () => () => undefined,
    getAdapter: () => state.adapter,
    mount: () => {
      for (const callback of [...mounting]) {
        callback();
      }
    },
    onMount: (callback) => {
      mounting.add(callback);
      return () => mounting.delete(callback);
    },
    start: () => undefined,
    unmount: () => {
      for (const callback of [...unmounting]) {
        callback();
      }
    },
    onUnmount: (callback) => {
      unmounting.add(callback);
      return () => unmounting.delete(callback);
    },
    update: () => undefined,
    insert: (node) => {
      container.append(node);
      return () => {
        if (node.parentNode === container) {
          container.removeChild(node);
        }
      };
    },
  };
  return {
    region,
    container,
    change(next: Partial<MapEngineState>) {
      state = { ...state, ...next };
      for (const listener of [...listeners]) {
        listener();
      }
    },
  };
}

function sessionOf() {
  const harness = createDataLayersHarness();
  const { services } = harness;
  const session = createDataLayersSession({
    catalogue: services.layers,
    layerSource: services.fakes.layerSource,
    now: () => NOW,
    announce: () => harness.announce,
    isOffline: () => false,
  });
  session.connect();
  return { session, messages: services.messages };
}

function inputsFor(
  over: Partial<RegionContentInputs> = {},
  layers: ReturnType<typeof sessionOf> | null = null,
): RegionContentInputs {
  return {
    bindings: {
      layers: layers
        ? {
            session: layers.session,
            options: {
              messages: layers.messages,
              formatters: createFormatterRegistry(),
              ignoreTaps: false,
            },
          }
        : null,
      draw: {
        handles: [],
        onHandleDrag: () => undefined,
        onHandleHover: () => undefined,
      },
    },
    geometry: PHONE,
    direction: "ltr",
    result: null,
    theme: "light",
    selected: null,
    drawn: null,
    accuracy: null,
    centreCrosshair: false,
    stops: { stops: [], showCrosshair: false },
    pin: null,
    highlights: null,
    messages: createFakeServices().messages,
    announce: vi.fn(),
    ...over,
  };
}

const layerIds = (adapter: FakeMapAdapter) =>
  adapter.drawnLayers().map(({ id }) => id);
const testId = (container: HTMLElement, id: string) =>
  container.querySelector(`[data-testid="${id}"]`);

describe("createRegionContent: bindings", () => {
  it("connects the layers and the handles once the engine exists, and not before", () => {
    const layers = sessionOf();
    layers.session.setEnabled(SAMPLE_TILE_LAYER.id, true);
    const adapter = new FakeMapAdapter();
    const { region, change } = stubRegion(null);
    const inputs = inputsFor({}, layers);
    createRegionContent(region, tags, {
      ...inputs,
      bindings: {
        ...inputs.bindings,
        draw: { ...inputs.bindings.draw, handles: [HANDLE] },
      },
    });
    expect(layerIds(adapter)).toEqual([]);

    change({ adapter });

    expect(layerIds(adapter)).toEqual([SAMPLE_TILE_LAYER.id]);
    expect(adapter.editHandles()).toEqual([HANDLE]);
  });

  it("stops the bindings on the old engine and starts them on the new one", () => {
    const layers = sessionOf();
    layers.session.setEnabled(SAMPLE_TILE_LAYER.id, true);
    const before = new FakeMapAdapter();
    const after = new FakeMapAdapter();
    const { region, change } = stubRegion(before);
    createRegionContent(region, tags, inputsFor({}, layers));

    change({ adapter: after });

    expect(layerIds(before)).toEqual([]);
    expect(layerIds(after)).toEqual([SAMPLE_TILE_LAYER.id]);
  });

  it("starts new bindings, once, for a different layers session, and gives the same one new inputs without reconnecting", () => {
    const first = sessionOf();
    const second = sessionOf();
    first.session.setEnabled(SAMPLE_TILE_LAYER.id, true);
    second.session.setEnabled(SAMPLE_FEED_LAYER.id, true);
    const adapter = new FakeMapAdapter();
    const { region } = stubRegion(adapter);
    const content = createRegionContent(region, tags, inputsFor({}, first));
    const setEditHandles = vi.spyOn(adapter, "setEditHandles");
    const withHandles = (from: typeof first) => {
      const inputs = inputsFor({}, from);
      return {
        ...inputs,
        bindings: {
          ...inputs.bindings,
          draw: { ...inputs.bindings.draw, handles: [HANDLE] },
        },
      };
    };

    content.update(withHandles(first));
    expect(setEditHandles.mock.calls).toEqual([[[HANDLE]]]);
    content.update(withHandles(second));

    expect(layerIds(adapter)).not.toContain(SAMPLE_TILE_LAYER.id);
    expect(setEditHandles.mock.calls).toEqual([[[HANDLE]], [[]], [[HANDLE]]]);
  });

  it("takes the layers and the handles off the map when the region is taken down", () => {
    const layers = sessionOf();
    layers.session.setEnabled(SAMPLE_TILE_LAYER.id, true);
    const adapter = new FakeMapAdapter();
    const { region } = stubRegion(adapter);
    createRegionContent(region, tags, inputsFor({}, layers));
    expect(layerIds(adapter)).toEqual([SAMPLE_TILE_LAYER.id]);

    region.unmount();

    expect(layerIds(adapter)).toEqual([]);
  });
});

describe("createRegionContent: directions", () => {
  it("draws the result on the engine, the new one when it changes, and nothing when it goes", () => {
    const adapter = new FakeMapAdapter();
    const { region } = stubRegion(adapter);
    const content = createRegionContent(
      region,
      tags,
      inputsFor({ result: ROUTE }),
    );
    expect(layerIds(adapter)).toEqual([ROUTE_CASING_LAYER_ID, ROUTE_LAYER_ID]);

    content.update(inputsFor({ result: AREA }));
    expect(layerIds(adapter)).toEqual([AREA_CASING_LAYER_ID, AREA_LAYER_ID]);
    content.update(inputsFor({ result: null }));

    expect(adapter.drawnLayers()).toEqual([]);
  });

  it("draws the route again in the new theme's colours when the theme changes", () => {
    const adapter = new FakeMapAdapter();
    const { region } = stubRegion(adapter);
    const content = createRegionContent(
      region,
      tags,
      inputsFor({ result: ROUTE }),
    );
    const set = vi.spyOn(adapter, "setShapeLayer");

    content.update(inputsFor({ result: ROUTE, theme: "dark" }));

    expect(set.mock.calls.at(-1)?.[1]?.colour).toBe(
      toHex(parseColour(tokenValues.themeValues.dark.colour.mapRoute)),
    );
  });

  it("draws the result again on a new engine and takes it off the old one", () => {
    const first = new FakeMapAdapter();
    const second = new FakeMapAdapter();
    const { region, change } = stubRegion(first);
    createRegionContent(region, tags, inputsFor({ result: ROUTE }));

    change({ adapter: second });

    expect(first.drawnLayers()).toEqual([]);
    expect(layerIds(second)).toEqual([ROUTE_CASING_LAYER_ID, ROUTE_LAYER_ID]);
  });

  it("takes what it drew off the engine when the region is taken down", () => {
    const adapter = new FakeMapAdapter();
    const { region } = stubRegion(adapter);
    createRegionContent(region, tags, inputsFor({ result: ROUTE }));

    region.unmount();

    expect(adapter.drawnLayers()).toEqual([]);
  });

  it("fits a route once, clear of the right-hand panel and left-hand controls, and not again when the panel moves", () => {
    const adapter = new FakeMapAdapter();
    const fit = vi.spyOn(adapter, "fitBounds");
    const { region } = stubRegion(adapter);
    const panel = (panelEdge: number, result: RouteOutcome | AreaOutcome) =>
      inputsFor({
        direction: "rtl",
        result,
        geometry: {
          layout: "panel",
          viewport: { width: 800, height: 600 },
          panelEdge,
        },
      });
    const content = createRegionContent(region, tags, panel(300, ROUTE));
    expect(fit).toHaveBeenCalledWith(expect.anything(), {
      maxZoom: FIT_MAX_ZOOM,
      padding: { top: 112, right: 356, bottom: 56, left: 104 },
    });

    content.update(panel(400, ROUTE));
    expect(fit).toHaveBeenCalledTimes(1);
    content.update(panel(400, AREA));

    expect(fit).toHaveBeenLastCalledWith(expect.anything(), {
      maxZoom: FIT_MAX_ZOOM,
      padding: { top: 112, right: 456, bottom: 56, left: 104 },
    });
  });
});

describe("createRegionContent: overlays", () => {
  it("draws the pin and the directions stops it is given", () => {
    const { region, container } = stubRegion(new FakeMapAdapter());
    createRegionContent(
      region,
      tags,
      inputsFor({
        pin: POINT,
        stops: {
          stops: [
            { id: "a", position: POINT },
            { id: "b", position: { lat: 10.5, lng: 20.5 } },
          ],
          showCrosshair: false,
        },
      }),
    );

    expect(testId(container, "pin-marker")).not.toBeNull();
    expect(
      [...container.querySelectorAll('[data-testid="directions-stop"]')].map(
        (stop) => stop.querySelector("text")?.textContent,
      ),
    ).toEqual(["A", "B"]);
    expect(testId(container, "directions-crosshair")).toBeNull();
  });

  it("draws the accuracy circle and the centre crosshair", () => {
    const { region, container } = stubRegion(new FakeMapAdapter());
    createRegionContent(
      region,
      tags,
      inputsFor({
        accuracy: { center: POINT, accuracyMetres: 500 },
        centreCrosshair: true,
      }),
    );

    expect(testId(container, "accuracy-circle")).not.toBeNull();
    expect(testId(container, "centre-crosshair")).not.toBeNull();
  });

  it("draws the feature whose card is open", () => {
    const { region, container } = stubRegion(new FakeMapAdapter());
    createRegionContent(
      region,
      tags,
      inputsFor({
        selected: {
          id: "s",
          geometry: { type: "Point", coordinates: [20, 10] },
          fields: {},
        },
      }),
    );

    expect(testId(container, "selection-marker")).not.toBeNull();
  });

  it("places the pin again as the view changes, and takes it away when it is cleared", () => {
    const adapter = new FakeMapAdapter();
    const moved: ViewState = {
      center: { lat: 10, lng: 21 },
      zoom: 6,
      bearing: 0,
    };
    const { region, container, change } = stubRegion(adapter);
    const content = createRegionContent(
      region,
      tags,
      inputsFor({ pin: POINT }),
    );
    const before = testId(container, "pin-marker")?.getAttribute("transform");

    adapter.setView(moved);
    change({ view: moved });
    expect(testId(container, "pin-marker")?.getAttribute("transform")).not.toBe(
      before,
    );
    content.update(inputsFor({ pin: null }));

    expect(testId(container, "pin-marker")).toBeNull();
  });

  it("draws the directions crosshair at the free centre, to the left of a right-to-left panel", () => {
    const { region, container } = stubRegion(new FakeMapAdapter());
    const content = createRegionContent(
      region,
      tags,
      inputsFor({ stops: { stops: [], showCrosshair: true } }),
    );
    const lines = () =>
      container
        .querySelector('[data-testid="directions-crosshair"]')
        ?.querySelectorAll("line");
    // The free centre of an 800 px map with a half-height sheet over it.
    expect(Number(lines()?.[0]?.getAttribute("y1"))).toBe(200);
    expect(Number(lines()?.[1]?.getAttribute("x1"))).toBe(195);

    content.update(
      inputsFor({
        direction: "rtl",
        stops: { stops: [], showCrosshair: true },
        geometry: {
          layout: "panel",
          viewport: { width: 800, height: 600 },
          panelEdge: 300,
        },
      }),
    );

    expect(Number(lines()?.[1]?.getAttribute("x1"))).toBe(250);
  });

  it("draws nothing before the engine exists, and takes the overlays away when it goes", () => {
    const { region, container, change } = stubRegion(null);
    createRegionContent(region, tags, inputsFor({ pin: POINT }));
    expect(container).toBeEmptyDOMElement();

    change({ adapter: new FakeMapAdapter() });
    expect(testId(container, "pin-marker")).not.toBeNull();
    change({ adapter: null });

    expect(container).toBeEmptyDOMElement();
  });
});

describe("createRegionContent: a map without WebGL", () => {
  it("says so, with the advice, and announces it assertively once", () => {
    const announce = vi.fn();
    const { region, container, change } = stubRegion(null);
    const messages = createFakeServices().messages;
    createRegionContent(region, tags, inputsFor({ announce, messages }));
    expect(testId(container, "webgl-unavailable")).toBeNull();

    change({ error: new MapEngineError("webgl-unavailable") });
    change({ error: new MapEngineError("webgl-unavailable") });

    const found = testId(container, "webgl-unavailable");
    expect(found?.textContent).toContain(EN_GB_CATALOGUE["app.webgl.title"]);
    expect(found?.textContent).toContain(EN_GB_CATALOGUE["app.webgl.advice"]);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce.mock.calls[0]?.[1]).toEqual({ priority: "assertive" });
  });

  it("words the message again when the language changes while it is shown", () => {
    const { region, container, change } = stubRegion(null);
    const first = inputsFor({});
    const content = createRegionContent(region, tags, first);
    change({ error: new MapEngineError("webgl-unavailable") });
    const other = createMessageCatalogue(
      "af",
      { ...EN_GB_CATALOGUE, "app.webgl.title": "Ander titel" },
      EN_GB_CATALOGUE,
    );

    content.update({ ...first, messages: other });

    expect(testId(container, "webgl-unavailable")?.textContent).toContain(
      "Ander titel",
    );
  });

  it("draws and says nothing for a map that works or that failed for another reason, and takes the message away when the error goes", () => {
    const announce = vi.fn();
    const { region, container, change } = stubRegion(null);
    createRegionContent(region, tags, inputsFor({ announce }));

    change({ error: new MapEngineError("load-failed") });
    expect(testId(container, "webgl-unavailable")).toBeNull();
    change({ error: new MapEngineError("webgl-unavailable") });
    change({ error: null });

    expect(testId(container, "webgl-unavailable")).toBeNull();
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it("says the words once, not again on each change of the engine, until the catalogue changes", () => {
    const { region, container, change } = stubRegion(null);
    const first = inputsFor({});
    const content = createRegionContent(region, tags, first);
    change({ error: new MapEngineError("webgl-unavailable") });
    const title = testId(container, "webgl-unavailable")?.querySelector("p");
    const write = vi.spyOn(title as HTMLElement, "textContent", "set");

    change({ view: { center: POINT, zoom: 5, bearing: 0 } });
    content.update(first);

    expect(write).not.toHaveBeenCalled();
  });
});

describe("createRegionContent: the life of the region", () => {
  it("does nothing when told something after it is destroyed", () => {
    const adapter = new FakeMapAdapter();
    const { region, change } = stubRegion(adapter);
    const content = createRegionContent(
      region,
      tags,
      inputsFor({ result: ROUTE }),
    );
    content.destroy();
    content.destroy();

    content.update(inputsFor({ result: AREA }));
    change({ adapter: new FakeMapAdapter() });
    region.mount(document.body);

    expect(adapter.drawnLayers()).toEqual([]);
  });

  it("does nothing when told something while the region is taken down", () => {
    const adapter = new FakeMapAdapter();
    const { region } = stubRegion(adapter);
    const content = createRegionContent(
      region,
      tags,
      inputsFor({ result: ROUTE }),
    );
    region.unmount();

    content.update(inputsFor({ result: AREA }));

    expect(adapter.drawnLayers()).toEqual([]);
  });

  it("connects again, and draws what it was last told, when the region is mounted again in a container lent anew", () => {
    const layers = sessionOf();
    layers.session.setEnabled(SAMPLE_TILE_LAYER.id, true);
    const adapter = new FakeMapAdapter();
    const { region, container } = stubRegion(adapter);
    const content = createRegionContent(
      region,
      tags,
      inputsFor({ pin: POINT }, layers),
    );
    region.unmount();
    expect(layerIds(adapter)).toEqual([]);
    expect(container.children).toHaveLength(0);

    content.update(inputsFor({ pin: POINT, result: ROUTE }, layers));
    region.mount(container);

    expect(layerIds(adapter)).toContain(SAMPLE_TILE_LAYER.id);
    expect(layerIds(adapter)).toContain(ROUTE_LAYER_ID);
    expect(container.children).toHaveLength(1);
  });

  it("does not connect again after it is destroyed, when the region is mounted again", () => {
    const adapter = new FakeMapAdapter();
    const { region } = stubRegion(adapter);
    const content = createRegionContent(
      region,
      tags,
      inputsFor({ result: ROUTE }),
    );
    content.destroy();

    region.mount(document.body);

    expect(adapter.drawnLayers()).toEqual([]);
  });
});
