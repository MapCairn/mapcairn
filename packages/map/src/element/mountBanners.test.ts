// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * The status banners of a mounted map: the connection notice and the tile
 * error, which the controller decides and the interface draws.
 */
import {
  announceOffline,
  announceTileError,
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  FakeDevicePreferences,
  FakeLayerSource,
  formatMessage,
  MemoryUrlState,
  SAMPLE_FEED_LAYER,
  type Services,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CONNECTION_SETTLE_MS } from "../controller/banners";
import {
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";
import type { MapCairnOptions } from "./types";

afterEach(destroyMounted);

const english = createMessageCatalogue(
  "en-GB",
  EN_GB_CATALOGUE,
  EN_GB_CATALOGUE,
);
/** Longer than the settle delay, which these tests wait out in real time. */
const WAIT_MS = CONNECTION_SETTLE_MS + 2000;

async function mounted(
  options: MapCairnOptions = {},
  more: Partial<Services> = {},
) {
  const preferences = new FakeDevicePreferences();
  const tools = harness();
  const element = container();
  const handle = mountOn(
    element,
    {
      ...tools,
      dependencies: {
        ...tools.dependencies,
        decorateServices: (services: Services) => ({
          ...services,
          preferences,
          ...more,
        }),
      },
    },
    options,
  );
  await drawn(handle);
  const adapter = tools.adapters[0];
  if (adapter === undefined) {
    throw new Error("the map made no adapter");
  }
  return { element, preferences, adapter };
}

const banner = (element: HTMLElement, id: string) =>
  element.querySelector<HTMLElement>(`[data-testid="${id}"]`);

function appears(element: HTMLElement, id: string) {
  return vi.waitFor(
    () => {
      const found = banner(element, id);
      expect(found, id).not.toBeNull();
      return found as HTMLElement;
    },
    { timeout: WAIT_MS },
  );
}

function action(shown: HTMLElement, name: string): HTMLElement {
  const found = [...shown.querySelectorAll<HTMLElement>("button")].find(
    (button) => button.textContent === name,
  );
  expect(found, name).toBeDefined();
  return found as HTMLElement;
}

describe("the connection notice on a mounted map", () => {
  it("says the device is offline once the signal has held, and goes when dismissed", async () => {
    const { element, preferences } = await mounted();
    preferences.set({ online: false });
    expect(banner(element, "connection-notice")).toBeNull();
    const notice = await appears(element, "connection-notice");
    await vi.waitFor(() =>
      expect(notice).toHaveTextContent(
        formatMessage(english, announceOffline()),
      ),
    );
    (
      notice.querySelector("button[aria-label='Dismiss']") as HTMLElement
    ).click();
    await vi.waitFor(() =>
      expect(banner(element, "connection-notice")).toBeNull(),
    );
  });

  it("says it is back and offers Try again for a tile that failed meanwhile", async () => {
    const { element, preferences, adapter } = await mounted();
    preferences.set({ online: false });
    await appears(element, "connection-notice");
    adapter.simulateTileError();
    preferences.set({ online: true });
    await vi.waitFor(
      () =>
        expect(banner(element, "connection-notice")).toHaveTextContent(
          "You are back online.",
        ),
      { timeout: WAIT_MS },
    );
    const notice = banner(element, "connection-notice") as HTMLElement;
    const before = vi.mocked(adapter.setBasemap).mock.calls.length;
    action(notice, "Try again").click();
    expect(vi.mocked(adapter.setBasemap).mock.calls.length).toBeGreaterThan(
      before,
    );
    await vi.waitFor(() =>
      expect(banner(element, "connection-notice")).toBeNull(),
    );
  });
});

describe("Try again after the connection comes back", () => {
  it("asks for a layer that could not load for want of a network", async () => {
    const source = new FakeLayerSource();
    source.fail(SAMPLE_FEED_LAYER.id, "network");
    const { element, preferences } = await mounted(
      {
        tools: ["map-options"],
        layers: [SAMPLE_FEED_LAYER],
        services: { layerSource: source },
      },
      {
        layerSource: source,
        url: new MemoryUrlState({
          layers: { enabled: [SAMPLE_FEED_LAYER.id], controls: {} },
        }),
      },
    );
    await vi.waitFor(() => expect(source.requests.length).toBeGreaterThan(0));
    preferences.set({ online: false });
    await appears(element, "connection-notice");
    preferences.set({ online: true });
    const notice = await vi.waitFor(
      () => {
        const found = banner(element, "connection-notice");
        expect(found).toHaveTextContent("You are back online.");
        return found as HTMLElement;
      },
      { timeout: WAIT_MS },
    );
    const before = source.requests.length;
    action(notice, "Try again").click();
    await vi.waitFor(() =>
      expect(source.requests.length).toBeGreaterThan(before),
    );
  });
});

describe("the tile error on a mounted map", () => {
  it("is shown with Retry, which draws the basemap again, and goes when dismissed", async () => {
    const { element, adapter } = await mounted();
    expect(banner(element, "tile-error")).toBeNull();
    adapter.simulateTileError();
    const error = await appears(element, "tile-error");
    await vi.waitFor(() =>
      expect(error).toHaveTextContent(
        formatMessage(english, announceTileError()),
      ),
    );
    const before = vi.mocked(adapter.setBasemap).mock.calls.length;
    action(error, "Retry").click();
    expect(vi.mocked(adapter.setBasemap).mock.calls.length).toBeGreaterThan(
      before,
    );
    (
      error.querySelector("button[aria-label='Dismiss']") as HTMLElement
    ).click();
    await vi.waitFor(() => expect(banner(element, "tile-error")).toBeNull());
  });

  it("is left out while the connection notice is up", async () => {
    const { element, preferences, adapter } = await mounted();
    adapter.simulateTileError();
    await appears(element, "tile-error");
    preferences.set({ online: false });
    await appears(element, "connection-notice");
    expect(banner(element, "tile-error")).toBeNull();
  });
});
