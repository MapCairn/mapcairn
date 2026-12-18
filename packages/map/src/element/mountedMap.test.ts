// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * When a mounted map draws what its parts say: the chrome's measurement a
 * frame later and before that frame paints, one pass at a time, and nothing
 * after the map is gone.
 */
import { EN_GB_CATALOGUE, FakeMapAdapter, type Services } from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  mockRect,
  stubResizeObserver,
} from "../chrome/MapChrome/chromeTestHarness";
import {
  container,
  destroyMounted,
  drawn,
  type Harness,
  harness,
  mountOn,
} from "./elementTestHarness";

/** What the tests change in the parts the map draws. */
const parts = vi.hoisted(() => ({
  updates: 0,
  depth: 0,
  deepest: 0,
  inUpdate: undefined as (() => void) | undefined,
  failNextChrome: false,
  failNextPalette: false,
}));

vi.mock("./regionContent", async (original) => {
  const actual = await original<typeof import("./regionContent")>();
  return {
    ...actual,
    createRegionContent: (
      ...given: Parameters<typeof actual.createRegionContent>
    ) => {
      const content = actual.createRegionContent(...given);
      return {
        ...content,
        update: (next: Parameters<typeof content.update>[0]) => {
          parts.updates += 1;
          parts.depth += 1;
          parts.deepest = Math.max(parts.deepest, parts.depth);
          parts.inUpdate?.();
          content.update(next);
          parts.depth -= 1;
        },
      };
    },
  };
});

vi.mock("../palette/mountedPalette", async (original) => {
  const actual = await original<typeof import("../palette/mountedPalette")>();
  return {
    ...actual,
    createMountedPalette: (
      ...given: Parameters<typeof actual.createMountedPalette>
    ) => {
      if (parts.failNextPalette) {
        parts.failNextPalette = false;
        throw new Error("The palette could not be built.");
      }
      return actual.createMountedPalette(...given);
    },
  };
});

vi.mock("./chromeHandle", async (original) => {
  const actual = await original<typeof import("./chromeHandle")>();
  return {
    ...actual,
    createMountedChrome: (
      ...given: Parameters<typeof actual.createMountedChrome>
    ) => {
      if (parts.failNextChrome) {
        parts.failNextChrome = false;
        throw new Error("The chrome could not be built.");
      }
      return actual.createMountedChrome(...given);
    },
  };
});

/** Fakes the animation frame and leaves every other timer real. */
const FRAME_TIMERS: Parameters<typeof vi.useFakeTimers>[0] = {
  toFake: ["requestAnimationFrame", "cancelAnimationFrame"],
};
const PHONE = { left: 0, top: 0, width: 390, height: 844 };
const DESKTOP = { left: 0, top: 0, width: 1280, height: 720 };
/** The most passes one change may start, as the map bounds them. */
const MAX_PASSES = 8;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  destroyMounted();
  parts.updates = 0;
  parts.depth = 0;
  parts.deepest = 0;
  parts.inUpdate = undefined;
  parts.failNextChrome = false;
  parts.failNextPalette = false;
});

/** A map, the services it draws with, and a way to report that its chrome was resized. */
async function mountedMap() {
  const observed = stubResizeObserver();
  let services: Services | undefined;
  const tools = harness();
  const element = container();
  const handle = mountOn(
    element,
    {
      ...tools,
      dependencies: {
        ...tools.dependencies,
        decorateServices: (made) => {
          services = made;
          return made;
        },
      },
    },
    {},
  );
  await drawn(handle);
  const root = await vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>("[data-chrome-root]");
    expect(found).not.toBeNull();
    return found as HTMLElement;
  });
  return {
    element,
    handle,
    root,
    services: services as Services,
    resize: (box: typeof PHONE) => {
      mockRect(root, box);
      observed.trigger(root);
    },
  };
}

describe("the chrome's measurement on a mounted map", () => {
  it("is drawn one animation frame after the observer reported it, and before any task", async () => {
    const { root, resize } = await mountedMap();
    vi.useFakeTimers(FRAME_TIMERS);
    const tasks: string[] = [];
    setTimeout(() => tasks.push("task"), 0);
    expect(root.dataset.layout).toBe("sheet");
    const before = parts.updates;

    resize(DESKTOP);

    expect(parts.updates).toBe(before);
    expect(root.dataset.layout).toBe("sheet");

    vi.advanceTimersToNextFrame();

    expect(parts.updates).toBeGreaterThan(before);
    expect(root.dataset.layout).toBe("panel");
    expect(tasks).toEqual([]);
  });

  it("draws as often for several reports in one frame as for one", async () => {
    const { resize } = await mountedMap();
    vi.useFakeTimers(FRAME_TIMERS);
    const drawsAfter = (reports: () => void): number => {
      const before = parts.updates;
      reports();
      vi.advanceTimersToNextFrame();
      return parts.updates - before;
    };

    const one = drawsAfter(() => resize(DESKTOP));
    const several = drawsAfter(() => {
      resize(PHONE);
      resize(DESKTOP);
      resize(PHONE);
      resize(DESKTOP);
    });

    expect(one).toBeGreaterThan(0);
    expect(several).toBe(one);
  });

  it("is never drawn after the map is destroyed, and its frame is cancelled", async () => {
    const { handle, resize } = await mountedMap();
    vi.useFakeTimers(FRAME_TIMERS);
    resize(DESKTOP);
    const before = parts.updates;

    handle.destroy();

    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersToNextFrame();
    expect(parts.updates).toBe(before);
  });
});

describe("a pass of a mounted map that causes a change", () => {
  it("is taken in by a pass after it, never inside it", async () => {
    const { services } = await mountedMap();
    let changed = false;
    parts.inUpdate = () => {
      if (!changed) {
        changed = true;
        services.settings.set({ theme: "dark" });
      }
    };
    const before = parts.updates;

    services.settings.set({ theme: "light" });

    expect(parts.updates - before).toBeGreaterThan(1);
    expect(parts.deepest).toBe(1);
  });

  it("stops after a bound and says so when the parts never settle", async () => {
    const { services } = await mountedMap();
    const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
    let theme: "light" | "dark" = "light";
    parts.inUpdate = () => {
      theme = theme === "light" ? "dark" : "light";
      services.settings.set({ theme });
    };
    const before = parts.updates;

    services.settings.set({ theme: "dark" });

    expect(parts.updates - before).toBeLessThanOrEqual(2 * MAX_PASSES);
    expect(parts.deepest).toBe(1);
    expect(said).toHaveBeenCalled();
  });
});

describe("an interface that cannot be built", () => {
  it("says the map could not start and leaves another map to draw", async () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
    parts.failNextChrome = true;
    const tools = harness();
    const first = container();
    const second = container();
    const failing = mountOn(first, tools);
    failing.ready.catch(() => undefined);
    const working = mountOn(second, tools);

    await drawn(working);

    expect(first.querySelector("[data-map-host]")?.textContent).toBe(
      EN_GB_CATALOGUE["app.banner.engineFailed"],
    );
    expect(first.querySelector("[data-chrome-root]")).toBeNull();
    expect(second.querySelector("[data-chrome-root]")).not.toBeNull();
    expect(tools.adapters).toHaveLength(1);
    expect(said).toHaveBeenCalledWith(expect.any(Error));
  });
});

describe("the adapter a mounted map reads its credits from", () => {
  /** An engine that fails its first mount, and a counter of every adapter built. */
  function failsOnce(): Harness {
    const adapters: FakeMapAdapter[] = [];
    return {
      adapters,
      dependencies: {
        createMapAdapter: () => {
          const adapter = new FakeMapAdapter(
            adapters.length === 0 ? { failMount: "load-failed" } : {},
          );
          vi.spyOn(adapter, "mount");
          adapters.push(adapter);
          return adapter;
        },
      },
    };
  }

  it("is the one adapter built when the interface is drawn, and the engine's first mount takes it", async () => {
    const tools = harness();
    const handle = mountOn(container(), tools, {});
    await drawn(handle);

    expect(tools.adapters).toHaveLength(1);
    expect(tools.adapters[0]?.mount).toHaveBeenCalledTimes(1);
    expect(tools.adapters[0]?.destroyed).toBe(false);
  });

  it("is followed by a fresh adapter when the engine mounts again", async () => {
    const tools = failsOnce();
    const handle = mountOn(container(), tools, { basemap: "liberty" });
    await handle.ready.catch(() => {});

    await vi.waitFor(() => expect(tools.adapters).toHaveLength(2));
    expect(tools.adapters[0]?.mount).toHaveBeenCalledTimes(1);
    expect(tools.adapters[1]).not.toBe(tools.adapters[0]);
    expect(tools.adapters[1]?.mount).toHaveBeenCalledTimes(1);
  });

  it("is destroyed when the interface is dropped before the engine has mounted", async () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
    parts.failNextPalette = true;
    const tools = harness();
    const handle = mountOn(container(), tools, {});
    handle.ready.catch(() => undefined);
    await vi.waitFor(() => expect(said).toHaveBeenCalled());

    expect(tools.adapters).toHaveLength(1);
    expect(tools.adapters[0]?.mount).not.toHaveBeenCalled();
    expect(tools.adapters[0]?.destroyed).toBe(true);
  });
});
