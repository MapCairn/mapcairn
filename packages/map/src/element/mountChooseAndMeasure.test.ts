// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * What a page can ask of a mounted map through its handle: pick a basemap as
 * the picker does, and show a measurement.
 */
import {
  type FakeMapAdapter,
  MemorySettingsStore,
  MemoryUrlState,
  type Services,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";
import { MountMapError } from "./MountMapError";
import type { MapCairnOptions, MapHandle } from "./types";

afterEach(destroyMounted);

const TOOLBAR = '[data-testid="measure-toolbar"]';
const READOUT = '[data-testid="measure-readout"]';

async function mounted(options: MapCairnOptions = { tools: ["measure"] }) {
  const state = {
    url: new MemoryUrlState(),
    settings: new MemorySettingsStore(),
  };
  const tools = harness();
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
  await drawn(handle);
  return { element, handle, state, tools };
}

function readout(element: HTMLElement): string {
  return element.querySelector(READOUT)?.textContent ?? "";
}

function shows(element: HTMLElement, pattern: RegExp): Promise<void> {
  return vi.waitFor(() => expect(readout(element)).toMatch(pattern));
}

describe("chooseBasemap on the handle", () => {
  it("saves the choice and the link once the map has loaded the basemap, as the picker does", async () => {
    const { handle, state, tools } = await mounted({ tools: ["map-options"] });
    const adapter = tools.adapters[0] as FakeMapAdapter;

    handle.chooseBasemap("liberty");

    await vi.waitFor(() =>
      expect(adapter.setBasemap).toHaveBeenCalledWith(
        expect.objectContaining({ id: "liberty" }),
      ),
    );
    await vi.waitFor(() =>
      expect(state.settings.get().basemapId).toBe("liberty"),
    );
    expect(state.url.read().basemapId).toBe("liberty");
  });

  it("does not save what update({ basemap }) asks for", async () => {
    const { handle, state, tools } = await mounted({ tools: ["map-options"] });
    const adapter = tools.adapters[0] as FakeMapAdapter;

    handle.update({ basemap: "liberty" });

    await vi.waitFor(() =>
      expect(adapter.setBasemap).toHaveBeenCalledWith(
        expect.objectContaining({ id: "liberty" }),
      ),
    );
    expect(state.settings.get().basemapId).toBeNull();
  });

  it("undoes a basemap whose provider turns out to be down, and goes back to the one drawn before", async () => {
    const { handle, state, tools } = await mounted({ tools: ["map-options"] });
    const adapter = tools.adapters[0] as FakeMapAdapter;
    handle.chooseBasemap("liberty");
    await vi.waitFor(() =>
      expect(state.settings.get().basemapId).toBe("liberty"),
    );

    adapter.simulateBasemapUnavailable();

    await vi.waitFor(() => expect(state.settings.get().basemapId).toBeNull());
    await vi.waitFor(() =>
      expect(adapter.setBasemap).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: "bright" }),
      ),
    );
  });

  it.each([
    ["an id the map does not offer", "nowhere"],
    ["a number", 3],
    ["nothing", undefined],
  ])("refuses %s with a MountMapError and saves nothing", async (_name, id) => {
    const { handle, state } = await mounted({ tools: ["map-options"] });

    expect(() => handle.chooseBasemap(id as never)).toThrow(MountMapError);
    expect(() => handle.chooseBasemap(id as never)).toThrow(/not offered/);
    expect(state.settings.get().basemapId).toBeNull();
  });

  it("does nothing after destroy()", async () => {
    const { handle, state } = await mounted({ tools: ["map-options"] });
    handle.destroy();

    expect(() => handle.chooseBasemap("liberty")).not.toThrow();
    expect(state.settings.get().basemapId).toBeNull();
  });
});

describe("showMeasurement on the handle", () => {
  const LINE = [
    { lat: 10, lng: 10 },
    { lat: 10, lng: 11 },
  ];
  const OUTLINE = [
    { lat: 10, lng: 10 },
    { lat: 10, lng: 11 },
    { lat: 11, lng: 11 },
  ];

  it("opens the measure tool with the points and their distance", async () => {
    const { element, handle } = await mounted();
    expect(element.querySelector(TOOLBAR)).toBeNull();

    handle.showMeasurement("distance", LINE);

    await vi.waitFor(() =>
      expect(element.querySelector(TOOLBAR)).not.toBeNull(),
    );
    await shows(element, /km/);
    expect(readout(element)).not.toMatch(/²/);
  });

  it("shows an area for the area mode", async () => {
    const { element, handle } = await mounted();

    handle.showMeasurement("area", OUTLINE);

    await shows(element, /²/);
  });

  it("replaces the points and the mode of a measurement that is open", async () => {
    const { element, handle } = await mounted();
    handle.showMeasurement("distance", LINE);
    await shows(element, /km/);
    const first = readout(element);

    handle.showMeasurement("distance", [
      { lat: 10, lng: 10 },
      { lat: 10, lng: 10.5 },
    ]);
    await vi.waitFor(() => {
      expect(readout(element)).toMatch(/km/);
      expect(readout(element)).not.toBe(first);
    });

    handle.showMeasurement("area", OUTLINE);
    await shows(element, /²/);
  });

  it("keeps its own copy of the points, so a later change by the page changes nothing", async () => {
    async function readoutAfterAddingAPoint(mutate: boolean) {
      const { element, handle } = await mounted();
      const points = LINE.map((point) => ({ ...point }));
      handle.showMeasurement("distance", points);
      await shows(element, /km/);
      if (mutate) {
        (points[1] as { lng: number }).lng = 60;
      }
      const add = await vi.waitFor(() => {
        const found = element.querySelector<HTMLElement>(
          '[data-testid="measure-add-point"]',
        );
        expect(found).not.toBeNull();
        return found as HTMLElement;
      });
      add.click();
      await vi.waitFor(() =>
        expect(
          element.querySelector<HTMLButtonElement>(
            '[data-testid="measure-undo"]',
          )?.disabled,
        ).toBe(false),
      );
      return readout(element);
    }

    expect(await readoutAfterAddingAPoint(true)).toBe(
      await readoutAfterAddingAPoint(false),
    );
  });

  it("clears an open measurement when given no points", async () => {
    const { element, handle } = await mounted();
    handle.showMeasurement("distance", LINE);
    await shows(element, /km/);

    handle.showMeasurement("distance", []);

    await vi.waitFor(() => expect(readout(element)).not.toMatch(/km/));
    expect(element.querySelector(TOOLBAR)).not.toBeNull();
  });

  it("validates before it checks the tool, so a bad mode is an error even without the measure tool", async () => {
    const { handle } = await mounted({ tools: ["settings"] });

    expect(() => handle.showMeasurement("volume" as never, LINE)).toThrow(
      MountMapError,
    );
  });

  it("does nothing when the page did not name the measure tool", async () => {
    const { element, handle } = await mounted({ tools: ["settings"] });

    handle.showMeasurement("distance", LINE);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(element.querySelector(TOOLBAR)).toBeNull();
  });

  it.each([
    ["a mode that is not one", "volume", LINE, /mode/],
    ["points that are not a list", "distance", "10,10", /points/],
    [
      "a point with no latitude",
      "distance",
      [{ lng: 1 }, { lat: 1, lng: 1 }],
      /points\[0\]\.lat/,
    ],
    [
      "a longitude beyond 180",
      "distance",
      [
        { lat: 1, lng: 1 },
        { lat: 1, lng: 181 },
      ],
      /points\[1\]\.lng must be a number from -180 to 180/,
    ],
    [
      "a latitude out of range",
      "distance",
      [
        { lat: 1, lng: 1 },
        { lat: 91, lng: 1 },
      ],
      /points\[1\]/,
    ],
  ])(
    "refuses %s with a MountMapError and opens nothing",
    async (_n, mode, points, message) => {
      const { element, handle } = await mounted();

      expect(() =>
        handle.showMeasurement(mode as never, points as never),
      ).toThrow(MountMapError);
      expect(() =>
        handle.showMeasurement(mode as never, points as never),
      ).toThrow(message);
      expect(element.querySelector(TOOLBAR)).toBeNull();
    },
  );

  it("does nothing after destroy()", async () => {
    const { element, handle } = await mounted();
    handle.destroy();

    expect(() => handle.showMeasurement("distance", LINE)).not.toThrow();
    expect(element.querySelector(TOOLBAR)).toBeNull();
  });
});
