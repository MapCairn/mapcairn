// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createBasemapAvailabilityStore,
  UNAVAILABLE_FOR_MS,
} from "./basemapAvailabilityStore";

describe("createBasemapAvailabilityStore", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts with every basemap available, and tells its listeners of each change", () => {
    const store = createBasemapAvailabilityStore();
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.getSnapshot().size).toBe(0);

    store.markUnavailable("osm");

    expect([...store.getSnapshot()]).toEqual(["osm"]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("gives the same set when a mark changes nothing", () => {
    const store = createBasemapAvailabilityStore();
    store.markUnavailable("osm");
    const before = store.getSnapshot();
    const listener = vi.fn();
    store.subscribe(listener);

    store.markUnavailable("osm");
    store.clear("other");

    expect(store.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it("forgets a mark after the time, and not before", () => {
    const store = createBasemapAvailabilityStore();
    store.markUnavailable("osm");

    vi.advanceTimersByTime(UNAVAILABLE_FOR_MS - 1);
    expect(store.getSnapshot().has("osm")).toBe(true);
    vi.advanceTimersByTime(1);

    expect(store.getSnapshot().has("osm")).toBe(false);
  });

  it("restarts the time when a basemap is marked again", () => {
    const store = createBasemapAvailabilityStore();
    store.markUnavailable("osm");
    vi.advanceTimersByTime(UNAVAILABLE_FOR_MS - 1000);
    store.markUnavailable("osm");
    vi.advanceTimersByTime(UNAVAILABLE_FOR_MS - 1000);

    expect(store.getSnapshot().has("osm")).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(store.getSnapshot().has("osm")).toBe(false);
  });

  it("clears one basemap, or all of them, and their timers", () => {
    const store = createBasemapAvailabilityStore();
    store.markUnavailable("a");
    store.markUnavailable("b");

    store.clear("a");
    expect([...store.getSnapshot()]).toEqual(["b"]);
    store.clear();

    expect(store.getSnapshot().size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("drops its timers when disposed", () => {
    const store = createBasemapAvailabilityStore();
    store.markUnavailable("osm");

    store.dispose();

    expect(vi.getTimerCount()).toBe(0);
  });

  it("ignores a basemap marked after it was disposed, and starts no timer", () => {
    const store = createBasemapAvailabilityStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.dispose();

    store.markUnavailable("osm");

    expect(store.getSnapshot().size).toBe(0);
    expect(listener).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps the marks of one store apart from another's", () => {
    const first = createBasemapAvailabilityStore();
    const second = createBasemapAvailabilityStore();

    first.markUnavailable("osm");

    expect(second.getSnapshot().size).toBe(0);
  });
});
