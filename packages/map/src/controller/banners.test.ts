// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices, getBasemap } from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONNECTION_SETTLE_MS, leadingBanner } from "./banners";
import { testController } from "./controllerTestHarness";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

/** A controller, and what a browser does to its connection signal. */
function setup(online = true) {
  const services = createFakeServices();
  services.fakes.preferences.set({ online });
  const { controller } = testController({ services });
  const { preferences } = services.fakes;
  return {
    controller,
    notice: () => controller.getState().banners.connection,
    /** The browser reports a new state, and the settle delay passes. */
    go(next: boolean, ms = CONNECTION_SETTLE_MS) {
      preferences.set({ online: next });
      vi.advanceTimersByTime(ms);
    },
    change(next: boolean) {
      preferences.set({ online: next });
    },
    wait(ms: number) {
      vi.advanceTimersByTime(ms);
    },
    preferences,
  };
}

describe("the connection notice", () => {
  it("says nothing while the device stays online", () => {
    const { notice, wait } = setup();
    wait(CONNECTION_SETTLE_MS * 3);
    expect(notice()).toBeNull();
  });

  it("says the device is offline once the signal has held for the settle delay, not before", () => {
    const { notice, change, wait } = setup();
    change(false);
    wait(CONNECTION_SETTLE_MS - 1);
    expect(notice()).toBeNull();
    wait(1);
    expect(notice()).toBe("offline");
  });

  it("says it once for a page that opens offline, after the delay", () => {
    const { notice, wait } = setup(false);
    expect(notice()).toBeNull();
    wait(CONNECTION_SETTLE_MS);
    expect(notice()).toBe("offline");
  });

  it("says the device is back, replacing the offline notice", () => {
    const { notice, go } = setup();
    go(false);
    go(true);
    expect(notice()).toBe("online");
  });

  it("says nothing for a connection that drops and returns within the settle delay", () => {
    const { notice, change, wait } = setup();
    change(false);
    wait(CONNECTION_SETTLE_MS - 1);
    change(true);
    wait(CONNECTION_SETTLE_MS * 2);
    expect(notice()).toBeNull();
  });

  it("does not say it is back after a blip it never reported as offline", () => {
    const { notice, go } = setup();
    go(false, CONNECTION_SETTLE_MS - 1);
    go(true);
    expect(notice()).toBeNull();
  });

  it("says each real change once when the connection keeps flipping", () => {
    const { notice, go } = setup();
    const seen: (string | null)[] = [];
    for (const next of [false, true, false, true]) {
      go(next);
      seen.push(notice());
    }
    expect(seen).toEqual(["offline", "online", "offline", "online"]);
  });

  it("does not start the delay again for a preference that is not the connection", () => {
    const { notice, change, wait, preferences } = setup();
    change(false);
    wait(CONNECTION_SETTLE_MS - 1);
    preferences.set({ reducedMotion: true });
    wait(1);
    expect(notice()).toBe("offline");
  });

  it("lets the person dismiss it, and says the next change again", () => {
    const { controller, notice, go } = setup();
    go(false);
    controller.dismissConnectionNotice();
    expect(notice()).toBeNull();
    go(true);
    expect(notice()).toBe("online");
  });

  it("tells a subscriber when it appears and when it is dismissed", () => {
    const { controller, go } = setup();
    const listener = vi.fn();
    controller.subscribe(listener);
    go(false);
    expect(listener).toHaveBeenCalledTimes(1);
    controller.dismissConnectionNotice();
    expect(listener).toHaveBeenCalledTimes(2);
    controller.dismissConnectionNotice();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("starts nothing once the controller is disposed mid-delay", () => {
    const { controller, change, wait, notice } = setup();
    const listener = vi.fn();
    controller.subscribe(listener);
    change(false);
    controller.dispose();
    wait(CONNECTION_SETTLE_MS);
    expect(notice()).toBeNull();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("the tile error", () => {
  it("is shown while the map reports one", () => {
    const { controller } = setup();
    expect(controller.getState().banners.tileError).toBe(false);
    controller.tileErrorChanged(true);
    expect(controller.getState().banners.tileError).toBe(true);
    controller.tileErrorChanged(false);
    expect(controller.getState().banners.tileError).toBe(false);
  });

  it("stays dismissed for the failure it was dismissed for, and returns for the next", () => {
    const { controller } = setup();
    controller.tileErrorChanged(true);
    controller.dismissTileError();
    expect(controller.getState().banners.tileError).toBe(false);
    controller.tileErrorChanged(true);
    expect(controller.getState().banners.tileError).toBe(false);
    controller.tileErrorChanged(false);
    controller.tileErrorChanged(true);
    expect(controller.getState().banners.tileError).toBe(true);
  });

  it("is left out while the connection notice is up, which says the same, and back after", () => {
    const { controller, go } = setup();
    controller.tileErrorChanged(true);
    go(false);
    expect(controller.getState().banners).toMatchObject({
      connection: "offline",
      tileError: false,
    });
    controller.dismissConnectionNotice();
    expect(controller.getState().banners.tileError).toBe(true);
  });

  it("changes nothing, and tells nobody, for a report that repeats", () => {
    const { controller } = setup();
    const listener = vi.fn();
    controller.subscribe(listener);
    controller.tileErrorChanged(false);
    controller.tileErrorChanged(true);
    controller.tileErrorChanged(true);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("which banner leads", () => {
  /** Raises a basemap failure, which the controller itself decides. */
  function failBasemap(controller: ReturnType<typeof setup>["controller"]) {
    const [osm, bright] = [getBasemap("osm"), getBasemap("bright")];
    if (!osm || !bright) {
      throw new Error("No basemap");
    }
    controller.basemapFailed(new Error("swap"), osm, bright);
  }
  const leading = (controller: ReturnType<typeof setup>["controller"]) =>
    controller.getState().banner;

  it("is none while nothing has anything to say", () => {
    expect(leading(setup().controller)).toBeNull();
  });

  it("is the most recently raised, so a stale location error does not hide a current notice", () => {
    const { controller, go } = setup();
    controller.locateErrorChanged(true);
    expect(leading(controller)).toBe("locate");
    go(false);
    expect(leading(controller)).toBe("connection");
  });

  it("hands over to the next most recent when the leading one goes", () => {
    const { controller, go } = setup();
    controller.locateErrorChanged(true);
    go(false);
    controller.dismissConnectionNotice();
    expect(leading(controller)).toBe("locate");
    controller.locateErrorChanged(false);
    expect(leading(controller)).toBeNull();
  });

  it("puts the connection notice over a basemap message raised before it", () => {
    const { controller, go } = setup();
    failBasemap(controller);
    expect(leading(controller)).toBe("basemap");
    go(false);
    expect(leading(controller)).toBe("connection");
    controller.dismissConnectionNotice();
    expect(leading(controller)).toBe("basemap");
  });

  it("puts a basemap message over a tile error raised before it", () => {
    const { controller } = setup();
    controller.tileErrorChanged(true);
    expect(leading(controller)).toBe("tile");
    failBasemap(controller);
    expect(leading(controller)).toBe("basemap");
    controller.goBackBasemap();
    expect(leading(controller)).toBe("tile");
  });

  it("brings a tile error that was left out behind the notice back after it, as the newest", () => {
    const { controller, go } = setup();
    controller.tileErrorChanged(true);
    go(false);
    controller.locateErrorChanged(true);
    controller.dismissConnectionNotice();
    expect(leading(controller)).toBe("tile");
  });

  it("ranks banners raised together as engine, locate, connection, basemap, tile", () => {
    const none = { engine: 0, locate: 0, connection: 0, basemap: 0, tile: 0 };
    expect(
      leadingBanner({
        engine: 1,
        locate: 1,
        connection: 1,
        basemap: 1,
        tile: 1,
      }),
    ).toBe("engine");
    expect(
      leadingBanner({ ...none, locate: 1, connection: 1, basemap: 1, tile: 1 }),
    ).toBe("locate");
    expect(leadingBanner({ ...none, connection: 1, basemap: 1, tile: 1 })).toBe(
      "connection",
    );
    expect(leadingBanner({ ...none, basemap: 1, tile: 1 })).toBe("basemap");
    expect(leadingBanner({ ...none, tile: 1 })).toBe("tile");
    expect(leadingBanner({ ...none, locate: 1, connection: 2 })).toBe(
      "connection",
    );
    expect(leadingBanner(none)).toBeNull();
  });
});

describe("a basemap reported unavailable while the device is offline", () => {
  function basemap(id: string) {
    const found = getBasemap(id);
    if (!found) {
      throw new Error(`No basemap ${id}`);
    }
    return found;
  }

  /** `osm` was drawn, then `bright`, so a report about `bright` would go back to `osm`. */
  function drawnTwo() {
    const built = setup();
    built.controller.basemapApplied(basemap("osm"));
    built.controller.basemapApplied(basemap("bright"));
    return built;
  }

  it("is no news: nothing is said and the map keeps its basemap, before the notice shows too", () => {
    const { controller, change } = drawnTwo();
    change(false);
    controller.basemapUnavailable(basemap("bright"), new Set(["bright"]));
    expect(controller.getState().basemapFailure).toBeNull();
    expect(controller.getState().basemapId).toBe("bright");
  });

  it("stays unsaid while the connection notice is up", () => {
    const { controller, go } = drawnTwo();
    go(false);
    controller.basemapUnavailable(basemap("bright"), new Set(["bright"]));
    expect(controller.getState().basemapFailure).toBeNull();
    expect(controller.getState().basemapId).toBe("bright");
  });

  it("is said again once the device is back and the provider is still down", () => {
    const { controller, go } = drawnTwo();
    go(false);
    go(true);
    controller.basemapUnavailable(basemap("bright"), new Set(["bright"]));
    expect(controller.getState().basemapFailure?.id).toBe("bright");
    expect(controller.getState().basemapId).toBe("osm");
  });
});

describe("the engine error", () => {
  const engine = (controller: ReturnType<typeof setup>["controller"]) =>
    controller.getState().banners.engine;

  it("says a map that failed to start or stopped, which a reload might fix", () => {
    const { controller } = setup();
    expect(engine(controller)).toBeNull();
    controller.engineErrorChanged("load-failed");
    expect(engine(controller)).toBe("failed");
    controller.engineErrorChanged("stopped");
    expect(engine(controller)).toBe("stopped");
  });

  it.each([
    "webgl-unavailable",
    "interface-load-failed",
    "export-failed",
  ] as const)("leaves %s to what else says it", (reason) => {
    const { controller } = setup();
    controller.engineErrorChanged(reason);
    expect(engine(controller)).toBeNull();
    expect(controller.getState().banner).toBeNull();
  });

  it("is gone when the map works again, and a dismissed one comes back for the next failure only", () => {
    const { controller } = setup();
    controller.engineErrorChanged("stopped");
    controller.dismissEngineError();
    expect(engine(controller)).toBeNull();
    controller.engineErrorChanged("stopped");
    expect(engine(controller)).toBeNull();
    controller.engineErrorChanged(null);
    controller.engineErrorChanged("stopped");
    expect(engine(controller)).toBe("stopped");
  });

  it("comes back when the failure is another kind, though the first was dismissed", () => {
    const { controller } = setup();
    controller.engineErrorChanged("load-failed");
    controller.dismissEngineError();
    controller.engineErrorChanged("stopped");
    expect(engine(controller)).toBe("stopped");
  });

  it("is the banner shown, and leads when it is raised with another", () => {
    const { controller } = setup();
    controller.engineErrorChanged("stopped");
    expect(controller.getState().banner).toBe("engine");
    controller.dismissEngineError();
    controller.locateErrorChanged(true);
    controller.engineErrorChanged(null);
    controller.engineErrorChanged("stopped");
    expect(controller.getState().banner).toBe("engine");
  });

  it("gives way to a banner raised after it, and returns when that one goes", () => {
    const { controller, go } = setup();
    controller.engineErrorChanged("stopped");
    go(false);
    expect(controller.getState().banner).toBe("connection");
    controller.dismissConnectionNotice();
    expect(controller.getState().banner).toBe("engine");
  });
});
