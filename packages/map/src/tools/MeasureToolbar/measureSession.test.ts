// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeMessageCatalogue,
  formatMessage,
  type LatLng,
  type UnitSystem,
} from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Announce } from "../../ui/LiveRegion";
import {
  createMeasureSession,
  MEASURE_ANNOUNCE_DELAY_MS,
  measureReadout,
} from "./measureSession";

function setup(
  options: {
    units?: UnitSystem;
    services?: ReturnType<typeof createFakeServices>;
  } = {},
) {
  const services = options.services ?? createFakeServices();
  const state = { units: options.units ?? "metric" };
  const announceUnits = state.units;
  const spoken: string[] = [];
  const announce: Announce = (said) => {
    spoken.push(
      typeof said === "string" ? said : formatMessage(services.messages, said),
    );
  };
  const session = createMeasureSession({
    announce: () => announce,
    units: announceUnits,
  });
  return {
    session,
    services,
    spoken,
    /** What the session holds, with the total worded as the toolbar shows it. */
    now: () => ({
      ...session.getSnapshot(),
      readout: measureReadout(
        session.getSnapshot(),
        state.units,
        services.messages,
      ),
    }),
    /** Changes the units the toolbar words the readout in, and tells the session, as the hook does. */
    useUnits(units: UnitSystem) {
      state.units = units;
      session.setUnits(units);
    },
  };
}

async function advance(ms: number) {
  await vi.advanceTimersByTimeAsync(ms);
}

const ORIGIN: LatLng = { lat: 0, lng: 0 };
/** One degree of longitude on the equator, about 111.2 km. */
const ONE_DEGREE_EAST: LatLng = { lat: 0, lng: 1 };

function addAll(
  session: ReturnType<typeof setup>["session"],
  points: readonly LatLng[],
) {
  for (const point of points) {
    session.addPoint(point);
  }
}

describe("createMeasureSession", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("state", () => {
    it("starts empty in distance mode with a zero readout", () => {
      const { now } = setup();
      expect(now()).toEqual({
        mode: "distance",
        points: [],
        total: null,
        readout: "0 m",
      });
    });

    it("adds points in order", () => {
      const { session, now } = setup();
      addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
      expect(now().points).toEqual([ORIGIN, ONE_DEGREE_EAST]);
    });

    it("undo removes the last point, and does nothing when empty", () => {
      const { session, now } = setup();
      addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
      session.undo();
      expect(now().points).toEqual([ORIGIN]);
      session.undo();
      const empty = session.getSnapshot();
      session.undo();
      expect(session.getSnapshot()).toBe(empty);
      expect(now().points).toEqual([]);
    });

    it("clear removes every point, and keeps the same snapshot when already empty", () => {
      const { session, now } = setup();
      addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
      session.clear();
      expect(now().points).toEqual([]);
      const empty = session.getSnapshot();
      session.clear();
      expect(session.getSnapshot()).toBe(empty);
    });

    it("moves one point and ignores an index out of range", () => {
      const { session, now } = setup();
      addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
      const moved = { lat: 1, lng: 1 };
      session.movePoint(1, moved);
      expect(now().points).toEqual([ORIGIN, moved]);
      const before = session.getSnapshot();
      session.movePoint(5, moved);
      session.movePoint(-1, moved);
      expect(session.getSnapshot()).toBe(before);
    });

    it("switches mode and keeps the points", () => {
      const { session, now } = setup();
      addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
      session.setMode("area");
      expect(now().mode).toBe("area");
      expect(now().points).toHaveLength(2);
    });

    it("keeps the same snapshot until something changes, and tells a subscriber of each change", () => {
      const { session } = setup();
      const heard = vi.fn();
      const stop = session.subscribe(heard);

      const first = session.getSnapshot();
      expect(session.getSnapshot()).toBe(first);
      session.addPoint(ORIGIN);
      session.setMode("area");
      session.setMode("area");
      expect(heard).toHaveBeenCalledTimes(2);
      expect(session.getSnapshot()).not.toBe(first);

      stop();
      session.clear();
      expect(heard).toHaveBeenCalledTimes(2);
    });
  });

  describe("distance", () => {
    it("has no total for a single point", () => {
      const { session, now } = setup();
      addAll(session, [ORIGIN]);
      expect(now().total).toBeNull();
      expect(now().readout).toBe("0 m");
    });

    it("writes the readout in Latin digits when the catalogue asks, and native digits otherwise", () => {
      for (const [numberingSystem, native] of [
        ["latn", false],
        [undefined, true],
      ] as const) {
        const { session, now } = setup({
          services: createFakeServices({
            messages: new FakeMessageCatalogue({
              language: "fa",
              numberingSystem,
            }),
          }),
        });
        addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
        expect(/[۰-۹]/u.test(now().readout)).toBe(native);
      }
    });

    it("measures metres along the geodesic", () => {
      const { session, now } = setup();
      addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
      expect(now().total).toBeGreaterThan(111_000);
      expect(now().total).toBeLessThan(111_400);
      expect(now().readout).toBe("111 km");
    });

    it("sums every segment", () => {
      const { session, now } = setup();
      addAll(session, [ORIGIN, ONE_DEGREE_EAST, { lat: 0, lng: 2 }]);
      expect(now().total).toBeGreaterThan(222_000);
      expect(now().total).toBeLessThan(222_800);
    });

    it("reads latitude and longitude the right way round", () => {
      const { session, now } = setup();
      // One degree east at 60 degrees north is about half as long as one
      // degree north. Swapping the axes would reverse the two answers.
      addAll(session, [
        { lat: 60, lng: 0 },
        { lat: 60, lng: 1 },
      ]);
      const east = now().total ?? 0;
      session.clear();
      addAll(session, [
        { lat: 60, lng: 0 },
        { lat: 61, lng: 0 },
      ]);
      const north = now().total ?? 0;
      expect(east).toBeGreaterThan(55_000);
      expect(east).toBeLessThan(56_500);
      expect(north).toBeGreaterThan(111_000);
      expect(north).toBeLessThan(111_400);
    });

    it("shows short distances in metres", () => {
      const { session, now } = setup();
      addAll(session, [ORIGIN, { lat: 0, lng: 0.001 }]);
      expect(now().readout).toBe("111 m");
    });

    it("uses imperial units when asked", () => {
      const { session, now } = setup({ units: "imperial" });
      addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
      expect(now().readout).toBe("69.1 mi");
    });

    it("follows the units when they change", () => {
      const { session, now, useUnits } = setup({ units: "metric" });
      addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
      useUnits("imperial");
      expect(now().readout).toBe("69.1 mi");
    });

    it("updates the total as a point is undone", () => {
      const { session, now } = setup();
      addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
      session.undo();
      expect(now().total).toBeNull();
      expect(now().readout).toBe("0 m");
    });
  });

  describe("area", () => {
    const TRIANGLE: LatLng[] = [
      { lat: 0, lng: 0 },
      { lat: 0, lng: 0.01 },
      { lat: 0.01, lng: 0 },
    ];

    it("needs three points", () => {
      const { session, now } = setup();
      session.setMode("area");
      addAll(session, TRIANGLE.slice(0, 2));
      expect(now().total).toBeNull();
      expect(now().readout).toBe("0 m²");
    });

    it("measures square metres, closing the ring itself", () => {
      const { session, now } = setup();
      session.setMode("area");
      addAll(session, TRIANGLE);
      // Half of a 0.01 degree square at the equator, about 1.236 km².
      expect(now().total).toBeGreaterThan(600_000);
      expect(now().total).toBeLessThan(640_000);
      expect(now().readout).toBe("61.8 ha");
    });

    it("gives a different total in each mode for the same points", () => {
      const { session, now } = setup();
      addAll(session, TRIANGLE);
      const length = now().total;
      session.setMode("area");
      expect(now().total).not.toBe(length);
    });

    it("uses imperial units when asked", () => {
      const { session, now } = setup({ units: "imperial" });
      session.setMode("area");
      addAll(session, TRIANGLE);
      expect(now().readout).toBe("153 ac");
    });
  });

  describe("announcements", () => {
    it("announces the total only after the points have been still", async () => {
      const { session, spoken } = setup();
      addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
      await advance(MEASURE_ANNOUNCE_DELAY_MS - 1);
      expect(spoken).toEqual([]);
      await advance(1);
      expect(spoken).toEqual(["Total distance 111 kilometres"]);
    });

    it("asks the catalogue for the total's wording and its unit, by key and parameters", async () => {
      const { session, services } = setup();
      addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
      await advance(MEASURE_ANNOUNCE_DELAY_MS);
      expect(services.fakes.messages.calls).toContainEqual({
        key: "units.kilometre",
        params: { count: 111 },
      });
      expect(services.fakes.messages.calls).toContainEqual({
        key: "announce.measureDistance",
        params: { distance: "111 kilometres" },
      });
    });

    it("announces nothing before there is a total", async () => {
      const { session, spoken } = setup();
      addAll(session, [ORIGIN]);
      await advance(5000);
      expect(spoken).toEqual([]);
    });

    it("announces once at the end of a run of changes, not on every one", async () => {
      const { session, spoken } = setup();
      addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
      await advance(MEASURE_ANNOUNCE_DELAY_MS);
      expect(spoken).toEqual(["Total distance 111 kilometres"]);
      // Drag the second vertex every 300ms for two seconds.
      for (let step = 1; step <= 6; step += 1) {
        session.movePoint(1, { lat: 0, lng: 1 + step * 0.1 });
        await advance(300);
        expect(spoken).toEqual(["Total distance 111 kilometres"]);
      }
      await advance(MEASURE_ANNOUNCE_DELAY_MS);
      expect(spoken).toEqual([
        "Total distance 111 kilometres",
        "Total distance 178 kilometres",
      ]);
    });

    it("does not announce a total that was undone before the pause ended", async () => {
      const { session, spoken } = setup();
      addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
      await advance(400);
      session.undo();
      await advance(5000);
      expect(spoken).toEqual([]);
    });

    it("announces the total again when the mode changes", async () => {
      const { session, spoken } = setup();
      addAll(session, [
        { lat: 0, lng: 0 },
        { lat: 0, lng: 0.01 },
        { lat: 0.01, lng: 0 },
      ]);
      await advance(MEASURE_ANNOUNCE_DELAY_MS);
      expect(spoken[0]).toMatch(/^Total distance /);
      session.setMode("area");
      await advance(MEASURE_ANNOUNCE_DELAY_MS);
      expect(spoken[1]).toBe("Total area 61.8 hectares");
    });

    it("says the unit in the chosen system, and again when the system changes", async () => {
      const { session, spoken, useUnits } = setup({ units: "imperial" });
      addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
      await advance(MEASURE_ANNOUNCE_DELAY_MS);
      expect(spoken).toEqual(["Total distance 69.1 miles"]);

      useUnits("metric");
      await advance(MEASURE_ANNOUNCE_DELAY_MS);

      expect(spoken).toEqual([
        "Total distance 69.1 miles",
        "Total distance 111 kilometres",
      ]);
    });

    it("does not announce again when it is told the units it already has", async () => {
      const { session, spoken } = setup();
      addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
      await advance(MEASURE_ANNOUNCE_DELAY_MS);

      session.setUnits("metric");
      await advance(MEASURE_ANNOUNCE_DELAY_MS * 2);

      expect(spoken).toHaveLength(1);
    });

    it("keeps waiting when told the units it already has, rather than starting the wait again", async () => {
      const { session, spoken } = setup();
      addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
      await advance(MEASURE_ANNOUNCE_DELAY_MS - 100);

      session.setUnits("metric");
      await advance(100);

      expect(spoken).toEqual(["Total distance 111 kilometres"]);
    });

    it("stops a pending announcement when it is disposed", async () => {
      const { session, spoken } = setup();
      addAll(session, [ORIGIN, ONE_DEGREE_EAST]);
      expect(vi.getTimerCount()).toBeGreaterThan(0);
      session.dispose();
      expect(vi.getTimerCount()).toBe(0);
      await advance(5000);
      expect(spoken).toEqual([]);
    });
  });
});
