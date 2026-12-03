// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * What a mounted map does with the pointer and the zoom buttons: the position
 * under the pointer in the readout, the zoom level beside it, the crosshair a
 * measurement takes its points from, and the zoom level said after a zoom
 * button.
 */
import {
  FakeDevicePreferences,
  type FakeMapAdapter,
  formatLatLng,
  formatZoom,
  type Services,
} from "@mapcairn/core";
import { act, fireEvent } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  mockRect,
  stubResizeObserver,
} from "../chrome/MapChrome/chromeTestHarness";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";
import type { MapCairnOptions } from "./types";
import { ZOOM_ANNOUNCE_DELAY_MS } from "./useZoomAnnouncement";

afterEach(() => {
  vi.useRealTimers();
  destroyMounted();
});

/** A short map, which has the side panel layout, unless `height` says otherwise. */
async function mounted(
  options: MapCairnOptions = {},
  { height = 300, finePointer = true } = {},
) {
  const preferences = new FakeDevicePreferences();
  preferences.set({ finePointer });
  const tools = harness();
  const element = container(height);
  await drawn(
    mountOn(
      element,
      {
        ...tools,
        dependencies: {
          ...tools.dependencies,
          decorateServices: (services: Services) => ({
            ...services,
            preferences,
          }),
        },
      },
      options,
    ),
  );
  return { element, adapter: tools.adapters[0] as FakeMapAdapter };
}

const byTestId = (element: HTMLElement, id: string) =>
  element.querySelector<HTMLElement>(`[data-testid="${id}"]`);

/** Clicks as a person does, inside `act`, so the map's updates are settled. */
function press(control: HTMLElement) {
  act(() => control.click());
}

const POINTER = { x: 20, y: 30 };

function movePointer(element: HTMLElement) {
  act(() => {
    fireEvent.pointerMove(byTestId(element, "map-host") as HTMLElement, {
      pointerType: "mouse",
      clientX: POINTER.x,
      clientY: POINTER.y,
    });
  });
}

const readoutOf = (element: HTMLElement) =>
  vi.waitFor(() => {
    const found = byTestId(element, "map-readout");
    expect(found).not.toBeNull();
    return found as HTMLElement;
  });

describe("the position under the pointer", () => {
  it("shows in the readout, the position the pointer is at, and goes when it leaves the readout", async () => {
    const { element, adapter } = await mounted();
    const readout = await readoutOf(element);
    const coordinates = /-?\d+\.\d{5}, -?\d+\.\d{5}/;
    expect(readout.textContent).not.toMatch(coordinates);

    movePointer(element);

    const under = formatLatLng(adapter.unproject(POINTER));
    await vi.waitFor(() => expect(readout.textContent).toContain(under));
    act(() => {
      fireEvent.pointerLeave(readout, { pointerType: "mouse" });
    });
    await vi.waitFor(() =>
      expect(readout.textContent).not.toMatch(coordinates),
    );
  });

  it("is not shown for a coarse pointer, which has no position to show", async () => {
    const { element } = await mounted({}, { finePointer: false });
    const readout = await readoutOf(element);

    movePointer(element);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(readout.textContent).not.toMatch(/-?\d+\.\d{5}, -?\d+\.\d{5}/);
  });
});

describe("the zoom level in the readout", () => {
  /** Reports the size of the chrome, which the jsdom page has no layout to measure. */
  async function sized(
    options: { finePointer: boolean },
    box: { width: number; height: number },
  ) {
    const observed = stubResizeObserver();
    const map = await mounted({}, options);
    const root = await vi.waitFor(() => {
      const found = map.element.querySelector("[data-chrome-root]");
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    mockRect(root, { left: 0, top: 0, ...box });
    act(() => observed.trigger());
    return { ...map, root, readout: await readoutOf(map.element) };
  }

  afterEach(() => vi.unstubAllGlobals());

  it("is shown with a fine pointer in the side panel layout, at the map's own zoom", async () => {
    const { root, readout, adapter } = await sized(
      { finePointer: true },
      { width: 1024, height: 768 },
    );

    await vi.waitFor(() => expect(root.dataset.layout).toBe("panel"));
    await vi.waitFor(() =>
      expect(readout.textContent).toContain(
        `z ${formatZoom(adapter.getView().zoom, "en-GB")}`,
      ),
    );
  });

  it("is left out in the sheet layout", async () => {
    const { root, readout } = await sized(
      { finePointer: true },
      { width: 390, height: 844 },
    );

    await vi.waitFor(() => expect(root.dataset.layout).toBe("sheet"));
    expect(readout.textContent).not.toMatch(/z \d/);
  });

  it("is left out for a coarse pointer, whatever the layout", async () => {
    const { root, readout } = await sized(
      { finePointer: false },
      { width: 1024, height: 768 },
    );

    await vi.waitFor(() => expect(root.dataset.layout).toBe("panel"));
    expect(readout.textContent).not.toMatch(/z \d/);
  });
});

describe("the sheet of a mounted map", () => {
  it("carries the id the host's browser specs find it by", async () => {
    const { element } = await mounted({ tools: ["map-options"] });
    press(await button(element, "Map options"));

    await vi.waitFor(() =>
      expect(
        byTestId(element, "map-options-sheet")?.getAttribute("data-chrome"),
      ).toBe("sheet"),
    );
  });
});

describe("the crosshair of a measurement", () => {
  it("is drawn over the middle of the map while the measure tool is open, and not before or after", async () => {
    const { element } = await mounted({ tools: ["measure"] });
    expect(byTestId(element, "centre-crosshair")).toBeNull();

    press(await button(element, "Measure distance and area"));
    await vi.waitFor(() =>
      expect(byTestId(element, "centre-crosshair")).not.toBeNull(),
    );
    expect(byTestId(element, "measure-overlay")).not.toBeNull();

    press(await button(element, "Measure distance and area"));
    await vi.waitFor(() =>
      expect(byTestId(element, "centre-crosshair")).toBeNull(),
    );
  });
});

describe("the zoom buttons", () => {
  it("say the zoom level once it has settled, politely", async () => {
    const { element } = await mounted();
    const polite = () =>
      element.querySelector('[data-testid="live-region-polite"]')?.textContent;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    press(await button(element, "Zoom in"));
    await act(() => vi.advanceTimersByTimeAsync(ZOOM_ANNOUNCE_DELAY_MS - 1));
    expect(polite() ?? "").not.toMatch(/Zoom level/);
    await act(() => vi.advanceTimersByTimeAsync(2000));

    expect(polite()).toMatch(/Zoom level \d/);
  });
});
