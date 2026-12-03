// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeMapAdapterFactory,
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  FAKE_RASTER_BASEMAP,
  type FakeMapAdapter,
  type MapAdapter,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createMapRegion,
  type MapRegion,
  type MapRegionInputs,
} from "./mapRegion";

const VIEW = { center: { lat: 0, lng: 0 }, zoom: 3, bearing: 0 };
const HELP_ID = "help";
const messages = createMessageCatalogue(
  "en-GB",
  EN_GB_CATALOGUE,
  EN_GB_CATALOGUE,
);

afterEach(() => {
  document.body.replaceChildren();
});

/** A region over fake engines, and the engines it has built. */
function setup(overrides: Partial<MapRegionInputs["engine"]> = {}) {
  const made: FakeMapAdapter[] = [];
  const factory = () => {
    const create = createFakeMapAdapterFactory((adapter) => {
      made.push(adapter);
    });
    return create();
  };
  const inputs = (
    engine: Partial<MapRegionInputs["engine"]> = {},
  ): MapRegionInputs => ({
    engine: {
      createAdapter: factory,
      basemap: FAKE_RASTER_BASEMAP,
      reducedMotion: false,
      projection: "flat",
      ...overrides,
      ...engine,
    },
    messages,
    cursor: "grab",
    keyHelp: [],
    shortcuts: {},
  });
  const region = createMapRegion(
    { initialView: VIEW, helpId: HELP_ID, testId: "map", id: "region" },
    inputs(),
  );
  const container = document.body.appendChild(document.createElement("div"));
  return { region, container, made, inputs };
}

const drawn = (region: MapRegion): Promise<MapAdapter> =>
  vi.waitFor(() => {
    const adapter = region.getAdapter();
    expect(adapter).not.toBeNull();
    return adapter as MapAdapter;
  });

describe("a map region", () => {
  it("draws nothing until it is lent a container", () => {
    const { region, container } = setup();

    expect(container.children).toHaveLength(0);
    expect(region.getAdapter()).toBeNull();
  });

  it("draws the focus stop, named, with its instructions beside it, and no engine yet", () => {
    const { region, container, made } = setup();

    region.mount(container);

    const section = container.querySelector("section");
    expect(section).toHaveAttribute("id", "region");
    expect(section).toHaveAttribute("data-testid", "map");
    expect(section).toHaveAttribute("data-map-host", "");
    expect(section).toHaveAttribute("tabindex", "0");
    expect(section).toHaveAttribute("aria-describedby", HELP_ID);
    expect(section).toHaveAttribute("aria-label", "Map");
    expect(document.getElementById(HELP_ID)?.textContent).toContain(
      "Arrow keys",
    );
    expect(made).toHaveLength(0);
  });

  it.each(["flat", "globe"] as const)(
    "marks the region with the %s shape and as busy from the moment it is drawn, before any engine, so a globe's space is painted at once",
    (projection) => {
      const { region, container, inputs } = setup();
      region.update(inputs({ projection }));

      region.mount(container);

      const section = container.querySelector("section");
      expect(section).toHaveAttribute("data-projection", projection);
      expect(section).toHaveAttribute("aria-busy", "true");
    },
  );

  it("writes no style attribute on anything it draws, so it works under a strict style policy", async () => {
    const { region, container, made } = setup();
    region.mount(container);
    region.start();
    await drawn(region);
    made[0]?.simulateLoading(true);
    region.insert(document.createElement("div"));

    expect(
      container.querySelector('[data-testid="map-loading"]'),
    ).not.toBeNull();
    expect(container.querySelectorAll("[style]")).toHaveLength(0);
  });

  it("draws once however often it is mounted", () => {
    const { region, container } = setup();

    region.mount(container);
    region.mount(container);

    expect(container.querySelectorAll("section")).toHaveLength(1);
  });

  it("starts the engine in the region only once, and not before it is mounted", async () => {
    const { region, container, made } = setup();

    region.start();
    expect(made).toHaveLength(0);

    region.mount(container);
    region.start();
    region.start();
    await drawn(region);

    expect(made).toHaveLength(1);
  });

  it("takes the connected parts away while the engine is still there, then the engine, then the nodes", async () => {
    const { region, container, made } = setup();
    region.mount(container);
    region.start();
    await drawn(region);
    const seen: boolean[] = [];
    region.onUnmount(() => {
      seen.push(made[0]?.destroyed ?? true);
    });

    region.unmount();

    expect(seen).toEqual([false]);
    expect(made[0]?.destroyed).toBe(true);
    expect(container.children).toHaveLength(0);
    expect(document.getElementById(HELP_ID)).toBeNull();
    expect(region.getAdapter()).toBeNull();
  });

  it("forgets a callback it was told to forget", async () => {
    const { region, container } = setup();
    region.mount(container);
    const callback = vi.fn();
    const forget = region.onUnmount(callback);

    forget();
    region.unmount();

    expect(callback).not.toHaveBeenCalled();
  });

  it("can be mounted and started again after it is taken down", async () => {
    const { region, container, made } = setup();
    region.mount(container);
    region.start();
    await drawn(region);
    region.unmount();

    region.mount(container);
    region.start();
    await vi.waitFor(() => expect(made).toHaveLength(2));

    expect(container.querySelectorAll("section")).toHaveLength(1);
  });

  it("does nothing when unmounted before it was mounted", () => {
    const { region } = setup();

    expect(() => region.unmount()).not.toThrow();
  });

  it("mounts the engine again when it is given another factory, and takes the first down", async () => {
    const { region, container, made, inputs } = setup();
    region.mount(container);
    region.start();
    await drawn(region);
    const next = createFakeMapAdapterFactory((adapter) => {
      made.push(adapter);
    });

    region.update(inputs({ createAdapter: next }));

    await vi.waitFor(() => expect(made).toHaveLength(2));
    expect(made[0]?.destroyed).toBe(true);
  });

  it("keeps its engine when the factory is the same", async () => {
    const { region, container, made, inputs } = setup();
    region.mount(container);
    region.start();
    await drawn(region);

    region.update(inputs({ reducedMotion: true }));

    expect(made).toHaveLength(1);
    expect(made[0]?.destroyed).toBe(false);
  });

  it("shows the loading track while the engine loads, in step with the motion preference, and takes it away when it has", async () => {
    const { region, container, made, inputs } = setup();
    region.mount(container);
    region.start();
    await drawn(region);
    made[0]?.simulateLoading(true);
    const track = () => container.querySelector('[data-testid="map-loading"]');
    const animated = track()?.className;
    expect(track()).toHaveAttribute("data-motion", "animated");

    region.update(inputs({ reducedMotion: true }));

    expect(track()).toHaveAttribute("data-motion", "static");
    expect(track()?.className).not.toBe(animated);
    made[0]?.simulateLoading(false);
    expect(track()).toBeNull();
  });

  it("puts what it is given in the region, in front of the loading track, and takes it out again", async () => {
    const { region, container } = setup();
    region.mount(container);
    const section = container.querySelector("section") as HTMLElement;
    const node = document.createElement("p");

    const remove = region.insert(node);

    expect(node.parentNode).toBe(section);
    remove();
    expect(node.parentNode).toBeNull();
    remove();
    expect(node.parentNode).toBeNull();
  });

  it("puts what it is given in front of the loading track, so the track stays on top", async () => {
    const { region, container, made } = setup();
    region.mount(container);
    region.start();
    await drawn(region);
    made[0]?.simulateLoading(true);
    const node = document.createElement("p");

    region.insert(node);

    const section = container.querySelector("section") as HTMLElement;
    const track = container.querySelector('[data-testid="map-loading"]');
    expect(Array.from(section.children).indexOf(node)).toBe(
      Array.from(section.children).indexOf(track as Element) - 1,
    );
  });

  it("lets what it was given go quietly when the region was taken down first", () => {
    const { region, container } = setup();
    region.mount(container);
    const remove = region.insert(document.createElement("p"));

    region.unmount();

    expect(() => remove()).not.toThrow();
  });

  it("offers the keys to the tool first, then pans the map", async () => {
    const onKeyCommand = vi.fn(() => true);
    const { region, container, inputs } = setup();
    region.update({ ...inputs(), onKeyCommand });
    region.mount(container);
    region.start();
    const adapter = (await drawn(region)) as FakeMapAdapter;
    const panBy = vi.spyOn(adapter, "panBy");
    const section = container.querySelector("section") as HTMLElement;

    section.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    expect(onKeyCommand).toHaveBeenCalledTimes(1);
    expect(panBy).not.toHaveBeenCalled();

    region.update({ ...inputs(), onKeyCommand: () => false });
    section.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    expect(panBy).toHaveBeenCalledWith(80, 0);
  });

  it("ignores a key pressed in a node put into the region beside the engine", async () => {
    const onKeyCommand = vi.fn(() => true);
    const { region, container, inputs } = setup();
    region.update({ ...inputs(), onKeyCommand });
    region.mount(container);
    region.start();
    await drawn(region);
    const inside = document.createElement("button");
    region.insert(inside);

    inside.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );

    expect(onKeyCommand).not.toHaveBeenCalled();
  });
});
