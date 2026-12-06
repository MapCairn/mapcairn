// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * What a mounted map hands the parts around the chrome from what the chrome
 * measured: the overlays and the route's fit, the end stack, and the sheet's
 * edges, which the session settles the bottom row from. The page has no
 * layout, so each test reports the size of the chrome through a stubbed
 * observer.
 */
import {
  computeDetentHeights,
  FakeLayerSource,
  type FakeMapAdapter,
  FakeRoutingProvider,
  formatLatLng,
  SAMPLE_ALERT_LAYER,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  mockRect,
  stubResizeObserver,
} from "../chrome/MapChrome/chromeTestHarness";
import type { MapChromeElement } from "../chrome/MapChrome/MapChromeElement";
import { fitPadding, freeCentre } from "../layers/reveal";
import { STOP_DISC_RADIUS_PX } from "../tools/Directions/directionsMapBinding";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";
import type { MapCairnOptions } from "./types";

afterEach(() => {
  vi.unstubAllGlobals();
  destroyMounted();
  document.documentElement.removeAttribute("dir");
  Reflect.deleteProperty(HTMLElement.prototype, "offsetParent");
});

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 720 };
const PANEL_WIDTH = 300;

/** A chrome the directions tool is measured in: its size, layout, panel edge and the page's direction. */
interface ChromeCase {
  readonly name: string;
  readonly box: { readonly width: number; readonly height: number };
  readonly layout: "sheet" | "panel";
  readonly panelEdge: number | null;
  readonly direction: "ltr" | "rtl";
}

const CASES: readonly ChromeCase[] = [
  {
    name: "a phone",
    box: PHONE,
    layout: "sheet",
    panelEdge: null,
    direction: "ltr",
  },
  {
    name: "a desktop with the side panel open",
    box: DESKTOP,
    layout: "panel",
    panelEdge: PANEL_WIDTH,
    direction: "ltr",
  },
  {
    name: "a right-to-left desktop with the side panel open",
    box: DESKTOP,
    layout: "panel",
    panelEdge: PANEL_WIDTH,
    direction: "rtl",
  },
];

/** The geometry the parts keep clear of the sheet are given in `chrome`. */
const geometryOf = ({ layout, box, panelEdge, direction }: ChromeCase) => ({
  layout,
  viewport: box,
  panelEdge,
  direction,
});

/** A route's fit adds a whole stop disc to every side of the room the chrome leaves. */
const withDiscRoom = (padding: ReturnType<typeof fitPadding>) => ({
  top: padding.top + STOP_DISC_RADIUS_PX * 2,
  right: padding.right + STOP_DISC_RADIUS_PX * 2,
  bottom: padding.bottom + STOP_DISC_RADIUS_PX * 2,
  left: padding.left + STOP_DISC_RADIUS_PX * 2,
});

/**
 * Gives the open side panel a width (the page has no layout), on the side the
 * page's direction puts it, so the sheet publishes the far edge it would.
 */
function stubPanelBox(direction: "ltr" | "rtl"): void {
  const isSurface = (node: HTMLElement) => node.dataset.chrome === "sheet";
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(
    function (this: HTMLElement) {
      return isSurface(this) ? PANEL_WIDTH : 0;
    },
  );
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(
    function (this: HTMLElement) {
      return isSurface(this) && direction === "rtl"
        ? DESKTOP.width - PANEL_WIDTH
        : 0;
    },
  );
  // happy-dom does not work the computed direction out from the page's `dir`.
  const computed = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((node, pseudo) => {
    const style = computed(node, pseudo);
    return node instanceof HTMLElement && isSurface(node)
      ? new Proxy(style, {
          get: (target, key) =>
            key === "direction" ? direction : Reflect.get(target, key),
        })
      : style;
  });
  // happy-dom has no `offsetParent`, so it is defined here and removed after.
  Object.defineProperty(HTMLElement.prototype, "offsetParent", {
    configurable: true,
    get(this: HTMLElement) {
      return isSurface(this) ? { clientWidth: DESKTOP.width } : null;
    },
  });
}

/** Mounts a map in `chrome`, which has the directions tool and a routing provider. */
async function directionsMap(chrome: ChromeCase, routing: FakeRoutingProvider) {
  document.documentElement.dir = chrome.direction;
  if (chrome.layout === "panel") {
    stubPanelBox(chrome.direction);
  }
  const map = await sizedMap(chrome.box, {
    tools: ["directions"],
    services: { routing },
  });
  await vi.waitFor(() => expect(map.root.dataset.layout).toBe(chrome.layout));
  return map;
}

/** Mounts a map whose chrome measures `box`, and waits for it to say so. */
async function sizedMap(
  box: { readonly width: number; readonly height: number },
  options: MapCairnOptions,
) {
  const observed = stubResizeObserver();
  const tools = harness();
  const element = container();
  // The fake engine takes its size from the element it is drawn in, and the
  // page has no layout, so every element not mocked on its own is that size.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, box.width, box.height),
  );
  const handle = mountOn(element, tools, options);
  await drawn(handle);
  const root = await vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>("[data-chrome-root]");
    expect(found).not.toBeNull();
    return found as HTMLElement;
  });
  mockRect(root, { left: 0, top: 0, ...box });
  observed.trigger();
  return {
    element,
    root,
    observed,
    handle,
    adapter: tools.adapters[0] as FakeMapAdapter,
  };
}

const find = (element: HTMLElement, selector: string) =>
  vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>(selector);
    expect(found, selector).not.toBeNull();
    return found as HTMLElement;
  });

const addAtCentre = (element: HTMLElement) =>
  [...element.querySelectorAll("button")].find(
    (candidate) => candidate.textContent?.trim() === "Add stop at map centre",
  );

describe.each(CASES)("the directions on a mounted map in $name", (chrome) => {
  it("puts the crosshair in the middle of what the chrome leaves free", async () => {
    const { element } = await directionsMap(chrome, new FakeRoutingProvider());

    (await button(element, "Directions")).click();

    const lines = (
      await find(element, '[data-testid="directions-crosshair"]')
    ).querySelectorAll("line");
    const free = freeCentre(geometryOf(chrome));
    await vi.waitFor(() => {
      expect(Number(lines[0]?.getAttribute("y1"))).toBe(free?.y);
      expect(Number(lines[1]?.getAttribute("x1"))).toBe(free?.x);
    });
  });

  it("adds a stop at the middle of what the chrome leaves free", async () => {
    const routing = new FakeRoutingProvider();
    const { element, adapter } = await directionsMap(chrome, routing);
    (await button(element, "Directions")).click();
    await find(element, '[data-testid="directions-panel"]');

    await vi.waitFor(() => expect(addAtCentre(element)).toBeDefined());
    addAtCentre(element)?.click();
    adapter.simulateClick({ lat: 1, lng: 1 });
    await vi.waitFor(() =>
      expect(
        element.querySelectorAll('[data-testid="directions-stop-row"]'),
      ).toHaveLength(2),
    );
    (await find(element, '[data-testid="directions-get-route"]')).click();

    const free = freeCentre(geometryOf(chrome));
    await vi.waitFor(() =>
      expect(routing.routeCalls[0]?.stops[0]).toEqual(
        adapter.unproject(free as { x: number; y: number }),
      ),
    );
  });

  it("fits a route clear of what the chrome covers", async () => {
    const { element, adapter } = await directionsMap(
      chrome,
      new FakeRoutingProvider(),
    );
    const fit = vi.spyOn(adapter, "fitBounds");
    (await button(element, "Directions")).click();
    await find(element, '[data-testid="directions-panel"]');
    adapter.simulateClick({ lat: 1, lng: 1 });
    adapter.simulateClick({ lat: 1, lng: 2 });
    await vi.waitFor(() =>
      expect(
        element.querySelectorAll('[data-testid="directions-stop-row"]'),
      ).toHaveLength(2),
    );

    (await find(element, '[data-testid="directions-get-route"]')).click();

    await vi.waitFor(() =>
      expect(fit).toHaveBeenCalledWith(expect.anything(), {
        maxZoom: expect.any(Number),
        padding: withDiscRoom(fitPadding(geometryOf(chrome))),
      }),
    );
  });

  it("fits a route once, and not again as the chrome changes size", async () => {
    const { element, root, observed, adapter } = await directionsMap(
      chrome,
      new FakeRoutingProvider(),
    );
    const fit = vi.spyOn(adapter, "fitBounds");
    (await button(element, "Directions")).click();
    await find(element, '[data-testid="directions-panel"]');
    adapter.simulateClick({ lat: 1, lng: 1 });
    adapter.simulateClick({ lat: 1, lng: 2 });
    await vi.waitFor(() =>
      expect(
        element.querySelectorAll('[data-testid="directions-stop-row"]'),
      ).toHaveLength(2),
    );
    (await find(element, '[data-testid="directions-get-route"]')).click();
    await vi.waitFor(() => expect(fit).toHaveBeenCalled());
    const fitted = fit.mock.calls.length;

    mockRect(root, {
      left: 0,
      top: 0,
      width: chrome.box.width,
      height: chrome.box.height + 40,
    });
    observed.trigger();
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(fit).toHaveBeenCalledTimes(fitted);
  });
});

describe("the end stack of a mounted map, with the chrome measured", () => {
  const zoomGroup = (element: HTMLElement) =>
    element.querySelector('[role="group"][aria-label="Zoom controls"]');

  it("keeps the zoom group on a tall chrome and gives it up on a short one", async () => {
    const tall = await sizedMap({ width: 1024, height: 900 }, {});
    await vi.waitFor(() => expect(zoomGroup(tall.element)).not.toBeNull());
    destroyMounted();

    const short = await sizedMap({ width: 1024, height: 120 }, {});
    await vi.waitFor(() => expect(short.root.dataset.layout).toBe("panel"));
    await vi.waitFor(() => expect(zoomGroup(short.element)).toBeNull());
  });
});

describe("the key of a mounted map, with the chrome measured", () => {
  /** Whether the key starts open once a layer is on, in a chrome of `box`. */
  async function opensAt(box: { width: number; height: number }) {
    const { element, handle } = await sizedMap(box, {
      tools: ["layers"],
      layers: [SAMPLE_ALERT_LAYER],
      services: { layerSource: new FakeLayerSource() },
    });
    await vi.waitFor(() =>
      expect(handle.layersState.getState().catalogue).toBe("ready"),
    );
    handle.setLayerEnabled(SAMPLE_ALERT_LAYER.id, true);
    const chip = await find(
      element,
      '[data-testid="map-key"] button[aria-expanded]',
    );
    return chip.getAttribute("aria-expanded");
  }

  it("starts open at the chrome's desktop size, and minimised at its phone size", async () => {
    expect(await opensAt({ width: 1280, height: 720 })).toBe("true");
    destroyMounted();
    expect(await opensAt(PHONE)).toBe("false");
  });
});

describe("the sheet of a mounted map, with the chrome measured", () => {
  it("is as tall as the chrome allows", async () => {
    const { element, root } = await sizedMap(PHONE, {
      tools: ["layers"],
    });
    await vi.waitFor(() => expect(root.dataset.layout).toBe("sheet"));

    (await button(element, "Layers")).click();

    const { full } = computeDetentHeights({
      viewportHeight: PHONE.height,
      insetBottom: 0,
    });
    await vi.waitFor(() =>
      expect(
        element
          .querySelector<HTMLElement>('[style*="--sheet-full-height"]')
          ?.style.getPropertyValue("--sheet-full-height"),
      ).toBe(`${full}px`),
    );
  });

  it("tells the session its detent, which hides the bottom row at full", async () => {
    const { element, root } = await sizedMap(PHONE, {
      tools: ["layers"],
    });
    await vi.waitFor(() => expect(root.dataset.layout).toBe("sheet"));
    (await button(element, "Layers")).click();
    expect(root.dataset.hideBottom).toBe("false");

    (await button(element, "Resize panel")).click();

    await vi.waitFor(() => expect(root.dataset.hideBottom).toBe("true"));
  });
});

describe("a mounted map whose container is moved in the page", () => {
  it("is measured again once it is back, by the chrome it had", async () => {
    const { element, root, observed } = await sizedMap(PHONE, {});
    await vi.waitFor(() => expect(root.dataset.layout).toBe("sheet"));
    expect(observed.isObserved(root)).toBe(true);
    const elsewhere = document.createElement("div");
    document.body.append(elsewhere);

    const box = (root.parentElement as MapChromeElement).backgroundBox;
    const marker = document.createElement("canvas");
    box?.append(marker);

    elsewhere.append(element);

    await vi.waitFor(() => expect(observed.isObserved(root)).toBe(true));
    expect(box?.parentElement).toBe(root);
    expect(box?.contains(marker)).toBe(true);
    expect(element.querySelector("[data-chrome-root]")).toBe(root);
    mockRect(root, { left: 0, top: 0, ...DESKTOP });
    observed.trigger();
    await vi.waitFor(() => expect(root.dataset.layout).toBe("panel"));
  });
});

const mapHost = (element: HTMLElement) => find(element, "[data-map-host]");

/** A long press, as the right button makes at once, at a pixel of the map. */
async function pressAt(element: HTMLElement, x: number, y: number) {
  (await mapHost(element)).dispatchEvent(
    new MouseEvent("contextmenu", {
      clientX: x,
      clientY: y,
      bubbles: true,
      cancelable: true,
    }),
  );
}

async function pressDropKey(element: HTMLElement) {
  (await mapHost(element)).dispatchEvent(
    new KeyboardEvent("keydown", { key: "p", bubbles: true, cancelable: true }),
  );
}

const coordinates = async (element: HTMLElement) =>
  (await find(element, '[data-testid="pin-coordinates"]')).textContent;

/** A map with the pin tool in `chrome`, whose engine holds the chrome's size. */
async function pinMap(chrome: ChromeCase) {
  document.documentElement.dir = chrome.direction;
  if (chrome.layout === "panel") {
    stubPanelBox(chrome.direction);
  }
  const map = await sizedMap(chrome.box, {
    tools: ["layers", "draw"],
  });
  await vi.waitFor(() => expect(map.root.dataset.layout).toBe(chrome.layout));
  // The engine is wired to the interface once Zoom in reaches it.
  const zoomIn = vi.spyOn(map.adapter, "zoomIn").mockImplementation(() => {});
  await vi.waitFor(async () => {
    (await button(map.element, "Zoom in")).click();
    expect(zoomIn).toHaveBeenCalled();
  });
  // Close enough in that no place on screen is also a world's width away.
  map.adapter.setView({ zoom: 8 });
  const free = freeCentre(geometryOf(chrome)) as { x: number; y: number };
  return { ...map, free };
}

describe.each(CASES)("a pin on a mounted map in $name", (chrome) => {
  it("is dropped by the sheet's button at the middle of what the chrome leaves free, and the map stays put", async () => {
    const map = await pinMap(chrome);
    (await button(map.element, "Layers")).click();
    const drop = await find(map.element, '[data-testid="drop-pin-button"]');
    // The panel publishes its edge once it has drawn.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const before = map.adapter.getView().center;
    const target = map.adapter.unproject(map.free);

    drop.click();

    expect(await coordinates(map.element)).toContain(formatLatLng(target));
    expect(map.adapter.getView().center).toEqual(before);
  });

  it("is dropped by P at the centre of a map nothing covers", async () => {
    const map = await pinMap(chrome);
    const centre = map.adapter.getView().center;

    await pressDropKey(map.element);

    expect(await coordinates(map.element)).toContain(formatLatLng(centre));
  });
});

describe("a pin under the sheet it opens", () => {
  const [phone, desktop] = CASES as [ChromeCase, ChromeCase];

  it("is brought into the free part of a phone's map after P", async () => {
    const map = await pinMap(phone);
    const centre = map.adapter.getView().center;

    await pressDropKey(map.element);

    await vi.waitFor(() => {
      expect(map.adapter.project(centre).y).toBeCloseTo(map.free.y, 3);
    });
  });

  it("is brought into the free part of a phone's map after a long press low down", async () => {
    const map = await pinMap(phone);
    const pressed = map.adapter.unproject({ x: 100, y: 700 });

    await pressAt(map.element, 100, 700);

    await vi.waitFor(() => {
      expect(map.adapter.project(pressed).y).toBeCloseTo(map.free.y, 3);
    });
  });

  it("leaves the map where it is after a long press that stays in view", async () => {
    const map = await pinMap(phone);
    const before = map.adapter.getView().center;

    await pressAt(map.element, 150, 200);
    await find(map.element, '[data-testid="pin-card"]');
    await new Promise((resolve) => requestAnimationFrame(resolve));

    expect(map.adapter.getView().center).toEqual(before);
  });

  it("waits for the side panel to say where it ends, then brings the pin clear of it", async () => {
    const map = await pinMap(desktop);
    const pressed = map.adapter.unproject({ x: 100, y: 300 });

    await pressAt(map.element, 100, 300);

    await vi.waitFor(() => {
      expect(map.adapter.project(pressed).x).toBeCloseTo(map.free.x, 3);
    });
  });

  it("moves the map once for each pin, so a person can pan away from it", async () => {
    const map = await pinMap(phone);
    await pressAt(map.element, 100, 700);
    await find(map.element, '[data-testid="pin-card"]');
    await new Promise((resolve) => requestAnimationFrame(resolve));

    map.adapter.panBy(0, -300);
    const panned = map.adapter.getView().center;
    map.observed.trigger();
    await new Promise((resolve) => requestAnimationFrame(resolve));

    expect(map.adapter.getView().center).toEqual(panned);
  });
});
