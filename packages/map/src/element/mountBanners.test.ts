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
  type LocationProvider,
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
  button as findButton,
  harness,
  mountOn,
} from "./elementTestHarness";
import type { MapCairnOptions } from "./types";

afterEach(() => {
  vi.useRealTimers();
  destroyMounted();
});

const english = createMessageCatalogue(
  "en-GB",
  EN_GB_CATALOGUE,
  EN_GB_CATALOGUE,
);
/** How long a message that dismisses itself stays, as the host's does. */
const AUTO_DISMISS_MS = 6000;

/**
 * A mounted map with its timers under the test's hand once it is drawn, so the
 * settle delay and the auto-dismissal are stepped, not waited for.
 */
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
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  return { element, preferences, adapter };
}

const banner = (element: HTMLElement, id: string) =>
  element.querySelector<HTMLElement>(`[data-testid="${id}"]`);

const announcer = (element: HTMLElement, kind: "polite" | "assertive") =>
  element.querySelector(`[data-testid="live-region-${kind}"]`)?.textContent;

/** The banner's own live region: the one inside it, not the announcer's. */
const liveRegion = (shown: HTMLElement) =>
  shown.querySelector<HTMLElement>('[role="status"], [role="alert"]');

function appears(element: HTMLElement, id: string) {
  return vi.waitFor(() => {
    const found = banner(element, id);
    expect(found, id).not.toBeNull();
    return found as HTMLElement;
  });
}

/** The browser reports a new state, and the settle delay passes. */
async function connectionChanges(
  preferences: FakeDevicePreferences,
  online: boolean,
) {
  preferences.set({ online });
  await vi.advanceTimersByTimeAsync(CONNECTION_SETTLE_MS);
}

function action(shown: HTMLElement, name: string): HTMLElement {
  const found = [...shown.querySelectorAll<HTMLElement>("button")].find(
    (button) => button.textContent === name,
  );
  expect(found, name).toBeDefined();
  return found as HTMLElement;
}

describe("the connection notice on a mounted map", () => {
  it("says the device is offline once the signal has held, as a status the announcer does not repeat", async () => {
    const { element, preferences } = await mounted();
    preferences.set({ online: false });
    await vi.advanceTimersByTimeAsync(CONNECTION_SETTLE_MS - 1);
    expect(banner(element, "connection-notice")).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    const notice = await appears(element, "connection-notice");
    await vi.waitFor(() =>
      expect(liveRegion(notice)).toHaveTextContent(
        formatMessage(english, announceOffline()),
      ),
    );
    expect(liveRegion(notice)?.getAttribute("role")).toBe("status");
    expect(announcer(element, "polite")).toBe("");
    expect(announcer(element, "assertive")).toBe("");
  });

  it("is not hidden by an engine failure the page gave no words for", async () => {
    const { element, preferences, adapter } = await mounted();
    await connectionChanges(preferences, false);
    await appears(element, "connection-notice");

    adapter.simulateFatalError();
    await vi.advanceTimersByTimeAsync(50);

    expect(banner(element, "connection-notice")).not.toBeNull();
  });

  it("goes when dismissed", async () => {
    const { element, preferences } = await mounted();
    await connectionChanges(preferences, false);
    const notice = await appears(element, "connection-notice");
    notice.querySelector<HTMLElement>("button[aria-label='Dismiss']")?.click();
    await vi.waitFor(() =>
      expect(banner(element, "connection-notice")).toBeNull(),
    );
  });

  it("dismisses itself after 6 seconds, as the host's does", async () => {
    const { element, preferences } = await mounted();
    await connectionChanges(preferences, false);
    await appears(element, "connection-notice");
    // The countdown starts once the message holds its text, a frame or two after it appears.
    await vi.waitFor(() =>
      expect(banner(element, "connection-notice")).toHaveTextContent(
        "You are offline",
      ),
    );
    // A little short of the delay, as polling for the notice moved the clock on.
    await vi.advanceTimersByTimeAsync(AUTO_DISMISS_MS - 1000);
    expect(banner(element, "connection-notice")).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1000);
    await vi.waitFor(() =>
      expect(banner(element, "connection-notice")).toBeNull(),
    );
  });

  it("says it is back and offers Try again for a tile that failed meanwhile", async () => {
    const { element, preferences, adapter } = await mounted();
    await connectionChanges(preferences, false);
    await appears(element, "connection-notice");
    adapter.simulateTileError();
    await connectionChanges(preferences, true);
    const notice = await vi.waitFor(() => {
      const found = banner(element, "connection-notice");
      expect(found).toHaveTextContent("You are back online.");
      return found as HTMLElement;
    });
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
    await connectionChanges(preferences, false);
    await appears(element, "connection-notice");
    await connectionChanges(preferences, true);
    const notice = await vi.waitFor(() => {
      const found = banner(element, "connection-notice");
      expect(found).toHaveTextContent("You are back online.");
      return found as HTMLElement;
    });
    const before = source.requests.length;
    action(notice, "Try again").click();
    await vi.waitFor(() =>
      expect(source.requests.length).toBeGreaterThan(before),
    );
  });
});

describe("the tile error on a mounted map", () => {
  it("is shown as an alert with Retry, which draws the basemap again, and goes when dismissed", async () => {
    const { element, adapter } = await mounted();
    expect(banner(element, "tile-error")).toBeNull();
    adapter.simulateTileError();
    const error = await appears(element, "tile-error");
    await vi.waitFor(() =>
      expect(liveRegion(error)).toHaveTextContent(
        formatMessage(english, announceTileError()),
      ),
    );
    expect(liveRegion(error)?.getAttribute("role")).toBe("alert");
    expect(announcer(element, "polite")).toBe("");
    expect(announcer(element, "assertive")).toBe("");
    const before = vi.mocked(adapter.setBasemap).mock.calls.length;
    action(error, "Retry").click();
    expect(vi.mocked(adapter.setBasemap).mock.calls.length).toBeGreaterThan(
      before,
    );
    error.querySelector<HTMLElement>("button[aria-label='Dismiss']")?.click();
    await vi.waitFor(() => expect(banner(element, "tile-error")).toBeNull());
  });

  it("gives focus to its own map when it goes away with focus inside it", async () => {
    const { element, adapter } = await mounted();
    adapter.simulateTileError();
    const error = await appears(element, "tile-error");
    const dismiss = error.querySelector<HTMLElement>(
      "button[aria-label='Dismiss']",
    );
    dismiss?.focus();

    dismiss?.click();

    await vi.waitFor(() => expect(banner(element, "tile-error")).toBeNull());
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        element.querySelector("[data-map-host]"),
      ),
    );
  });

  it("gives focus to each map's own region when two maps on one page each lose a banner", async () => {
    const first = await mounted();
    const second = await mounted();
    for (const { adapter } of [first, second]) {
      adapter.simulateTileError();
    }
    const dismissIn = async (element: HTMLElement) => {
      const error = await appears(element, "tile-error");
      const dismiss = error.querySelector<HTMLElement>(
        "button[aria-label='Dismiss']",
      );
      // Focus from nowhere, so only the map's own region can take it.
      (document.activeElement as HTMLElement | null)?.blur();
      dismiss?.focus();
      dismiss?.click();
      await vi.waitFor(() => expect(banner(element, "tile-error")).toBeNull());
    };
    const regionOf = (element: HTMLElement) =>
      element.querySelector("[data-map-host]");

    await dismissIn(second.element);
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(regionOf(second.element)),
    );
    await dismissIn(first.element);
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(regionOf(first.element)),
    );
  });

  it("gives focus to its own map when the connection notice goes away with focus inside it", async () => {
    const { element, preferences } = await mounted();
    await connectionChanges(preferences, false);
    const notice = await appears(element, "connection-notice");
    const dismiss = notice.querySelector<HTMLElement>(
      "button[aria-label='Dismiss']",
    );
    dismiss?.focus();

    dismiss?.click();

    await vi.waitFor(() =>
      expect(banner(element, "connection-notice")).toBeNull(),
    );
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        element.querySelector("[data-map-host]"),
      ),
    );
  });

  it("is left out while the connection notice is up", async () => {
    const { element, preferences, adapter } = await mounted();
    adapter.simulateTileError();
    await appears(element, "tile-error");
    await connectionChanges(preferences, false);
    await appears(element, "connection-notice");
    expect(banner(element, "tile-error")).toBeNull();
  });
});

describe("the banners in the bottom centre, together", () => {
  const failingLocation = {
    locate: () => Promise.reject(new Error("no")),
    watch: () => () => {},
  } as unknown as LocationProvider;

  /** Mounts a map whose Locate me has failed. Its error is the one with Try again; the tile error has Retry, the offline notice neither. */
  async function withLocateError() {
    const built = await mounted({
      tools: ["locate"],
      services: { location: failingLocation },
    });
    (await findButton(built.element, "Locate me")).click();
    const locateError = () =>
      [...built.element.querySelectorAll("button")].some(
        ({ textContent }) => textContent === "Try again",
      );
    await vi.waitFor(() => expect(locateError()).toBe(true));
    const dismissed = () =>
      built.element
        .querySelector<HTMLElement>("button[aria-label='Dismiss']")
        ?.click();
    const shown = () =>
      built.element.querySelectorAll("button[aria-label='Dismiss']").length;
    return { ...built, locateError, dismissed, shown };
  }

  it("show the newer tile error alone over the location error, and the location error when it goes", async () => {
    const { element, adapter, locateError, dismissed, shown } =
      await withLocateError();
    adapter.simulateTileError();
    await appears(element, "tile-error");
    expect(shown()).toBe(1);
    expect(locateError()).toBe(false);

    dismissed();
    await vi.waitFor(() => expect(locateError()).toBe(true));
    expect(banner(element, "tile-error")).toBeNull();
  });

  it("show the newer connection notice alone over the location error, and the location error when it goes", async () => {
    const { element, preferences, locateError, dismissed, shown } =
      await withLocateError();
    await connectionChanges(preferences, false);
    await appears(element, "connection-notice");
    expect(shown()).toBe(1);
    expect(locateError()).toBe(false);

    dismissed();
    await vi.waitFor(() => expect(locateError()).toBe(true));
    expect(banner(element, "connection-notice")).toBeNull();
  });
});
