// SPDX-License-Identifier: AGPL-3.0-only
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
  SAMPLE_ALERT_LAYER,
} from "@mapcairn/core";
import { act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  mockRect,
  stubResizeObserver,
} from "../chrome/MapChrome/chromeTestHarness";
import { fitPadding, freeCentre } from "../layers/reveal";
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
});

const PHONE = { width: 390, height: 844 };

/** Mounts a map whose chrome measures `box`, and waits for it to say so. */
async function sizedMap(
  box: { readonly width: number; readonly height: number },
  options: MapCairnOptions,
) {
  const observed = stubResizeObserver();
  const tools = harness();
  const element = container();
  const handle = mountOn(element, tools, options);
  await drawn(handle);
  const root = await vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>("[data-chrome-root]");
    expect(found).not.toBeNull();
    return found as HTMLElement;
  });
  mockRect(root, { left: 0, top: 0, ...box });
  act(() => observed.trigger());
  return {
    element,
    root,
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

describe("the directions on a mounted map, with the chrome measured", () => {
  const options = (): MapCairnOptions => ({
    tools: ["directions"],
    services: { routing: new FakeRoutingProvider() },
  });

  it("puts the crosshair in the middle of what the chrome leaves free", async () => {
    const { element, root } = await sizedMap(PHONE, options());
    await vi.waitFor(() => expect(root.dataset.layout).toBe("sheet"));

    (await button(element, "Directions")).click();

    const lines = (
      await find(element, '[data-testid="directions-crosshair"]')
    ).querySelectorAll("line");
    const free = freeCentre({
      layout: "sheet",
      viewport: PHONE,
      panelEdge: null,
    });
    await vi.waitFor(() => {
      expect(Number(lines[0]?.getAttribute("y1"))).toBe(free?.y);
      expect(Number(lines[1]?.getAttribute("x1"))).toBe(free?.x);
    });
  });

  it("adds a stop at the middle of what the chrome leaves free", async () => {
    const routing = new FakeRoutingProvider();
    const { element, root, adapter } = await sizedMap(PHONE, {
      tools: ["directions"],
      services: { routing },
    });
    await vi.waitFor(() => expect(root.dataset.layout).toBe("sheet"));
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

    const free = freeCentre({
      layout: "sheet",
      viewport: PHONE,
      panelEdge: null,
    });
    await vi.waitFor(() =>
      expect(routing.routeCalls[0]?.stops[0]).toEqual(
        adapter.unproject(free as { x: number; y: number }),
      ),
    );
  });

  it("fits a route clear of what the chrome covers", async () => {
    const { element, root, adapter } = await sizedMap(PHONE, options());
    await vi.waitFor(() => expect(root.dataset.layout).toBe("sheet"));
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
        padding: fitPadding({
          layout: "sheet",
          viewport: PHONE,
          panelEdge: null,
          direction: "ltr",
        }),
      }),
    );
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
      tools: ["map-options"],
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
      tools: ["map-options"],
    });
    await vi.waitFor(() => expect(root.dataset.layout).toBe("sheet"));

    (await button(element, "Map options")).click();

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
      tools: ["map-options"],
    });
    await vi.waitFor(() => expect(root.dataset.layout).toBe("sheet"));
    (await button(element, "Map options")).click();
    expect(root.dataset.hideBottom).toBe("false");

    (await button(element, "Resize panel")).click();

    await vi.waitFor(() => expect(root.dataset.hideBottom).toBe("true"));
  });
});
