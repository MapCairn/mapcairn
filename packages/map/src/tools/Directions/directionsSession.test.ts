// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeRoutingProvider,
  formatMessage,
  MAX_DIRECTION_STOPS,
  RoutingError,
  type RoutingProvider,
  type UnitSystem,
} from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Announce } from "../../ui/LiveRegion";
import {
  createDirectionsSession,
  type DirectionsSessionInputs,
} from "./directionsSession";

const PARIS = { lat: 48.8566, lng: 2.3522 };
const BERLIN = { lat: 52.52, lng: 13.405 };
const ROME = { lat: 41.9028, lng: 12.4964 };

interface Spoken {
  readonly text: string;
  readonly priority: string | undefined;
}

function setup(
  inputs: Partial<DirectionsSessionInputs> = {},
  services = createFakeServices(),
) {
  const spoken: Spoken[] = [];
  const announce: Announce = (said, options) => {
    spoken.push({
      text:
        typeof said === "string"
          ? said
          : formatMessage(services.messages, said),
      priority: options?.priority,
    });
  };
  const session = createDirectionsSession({
    provider: () => services.routing,
    announce: () => announce,
    units: () => "metric",
    ...inputs,
  });
  return { session, services, spoken };
}

function withTwoStops(
  inputs: Partial<DirectionsSessionInputs> = {},
  services = createFakeServices(),
) {
  const made = setup(inputs, services);
  made.session.addStop(PARIS, "Paris");
  made.session.addStop(BERLIN);
  made.spoken.length = 0;
  return made;
}

async function flush() {
  await vi.advanceTimersByTimeAsync(0);
}

const settled = { features: [], distanceMeters: 1, durationSeconds: 1 };

describe("createDirectionsSession", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("reading it", () => {
    it("starts with no stops, driving and idle, and asks the service for nothing", async () => {
      const { session, services } = setup();
      await flush();
      expect(session.getSnapshot()).toEqual({
        stops: [],
        mode: "drive",
        state: { status: "idle" },
      });
      expect(services.fakes.routing.routeCalls).toHaveLength(0);
    });

    it("returns the same snapshot until something changes", () => {
      const { session } = setup();
      const first = session.getSnapshot();
      expect(session.getSnapshot()).toBe(first);
      session.addStop(PARIS);
      expect(session.getSnapshot()).not.toBe(first);
    });

    it("calls each listener after a change, and stops calling one that has left", () => {
      const { session } = setup();
      const kept = vi.fn();
      const left = vi.fn();
      session.subscribe(kept);
      const leave = session.subscribe(left);
      expect(kept).not.toHaveBeenCalled();
      session.addStop(PARIS);
      expect(kept).toHaveBeenCalledTimes(1);
      expect(left).toHaveBeenCalledTimes(1);
      leave();
      session.addStop(BERLIN);
      expect(kept).toHaveBeenCalledTimes(2);
      expect(left).toHaveBeenCalledTimes(1);
    });

    it("lets a listener leave while it is being called", () => {
      const { session } = setup();
      const second = vi.fn();
      const leaveFirst = session.subscribe(() => leaveFirst());
      session.subscribe(second);
      session.addStop(PARIS);
      expect(second).toHaveBeenCalledTimes(1);
    });
  });

  describe("stops", () => {
    it("adds stops in order with ids and optional labels, and announces each", () => {
      const { session, spoken } = setup();
      session.addStop(PARIS, "Paris");
      session.addStop(BERLIN);
      const { stops } = session.getSnapshot();
      expect(stops.map((stop) => stop.position)).toEqual([PARIS, BERLIN]);
      expect(stops[0]?.label).toBe("Paris");
      expect(stops[1]).not.toHaveProperty("label");
      expect(new Set(stops.map((stop) => stop.id)).size).toBe(2);
      expect(spoken).toEqual([
        { text: "Stop A added, 1 stop", priority: "polite" },
        { text: "Stop B added, 2 stops", priority: "polite" },
      ]);
    });

    it("refuses stops past the maximum and says why, politely", () => {
      const { session, spoken } = setup();
      for (let index = 0; index < MAX_DIRECTION_STOPS; index += 1) {
        session.addStop({ lat: index, lng: index });
      }
      spoken.length = 0;
      const before = session.getSnapshot();
      session.addStop(PARIS);
      expect(session.getSnapshot()).toBe(before);
      expect(spoken).toEqual([
        {
          text: `You can add up to ${MAX_DIRECTION_STOPS} stops. Remove one to add another.`,
          priority: "polite",
        },
      ]);
    });

    it("moves and removes stops and announces both", () => {
      const { session, spoken } = withTwoStops();
      const second = session.getSnapshot().stops[1]?.id ?? "";
      session.moveStop(second, -1);
      expect(session.getSnapshot().stops[0]?.position).toEqual(BERLIN);
      session.removeStop(second);
      expect(session.getSnapshot().stops).toHaveLength(1);
      expect(spoken).toEqual([
        {
          text: "Stop moved to position 1 of 2, now stop A",
          priority: "polite",
        },
        { text: "Stop A removed", priority: "polite" },
      ]);
    });

    it("moves a stop later, and names the letter of the stop it removes", () => {
      const { session, spoken } = withTwoStops();
      const first = session.getSnapshot().stops[0]?.id ?? "";
      session.moveStop(first, 1);
      session.removeStop(first);
      expect(spoken).toEqual([
        {
          text: "Stop moved to position 2 of 2, now stop B",
          priority: "polite",
        },
        { text: "Stop B removed", priority: "polite" },
      ]);
    });

    it("ignores moving or removing a stop that is not there, and moving past either end", () => {
      const { session, spoken } = withTwoStops();
      const before = session.getSnapshot();
      session.moveStop("nope", 1);
      session.removeStop("nope");
      session.moveStop(before.stops[0]?.id ?? "", -1);
      session.moveStop(before.stops[1]?.id ?? "", 1);
      expect(session.getSnapshot()).toBe(before);
      expect(spoken).toEqual([]);
    });

    it("gives a stop an id that is not reused after another is removed", () => {
      const { session } = withTwoStops();
      const [first] = session.getSnapshot().stops;
      session.removeStop(first?.id ?? "");
      session.addStop(ROME);
      const ids = session.getSnapshot().stops.map((stop) => stop.id);
      expect(ids).not.toContain(first?.id);
      expect(new Set(ids).size).toBe(2);
    });

    it("takes two stops added in the same tick", () => {
      const { session } = setup();
      session.addStop(PARIS);
      session.addStop(BERLIN);
      expect(session.getSnapshot().stops).toHaveLength(2);
    });

    it("asks the catalog for each stop by key and parameters", () => {
      const { session, services } = setup();
      session.addStop(PARIS);
      session.addStop(BERLIN);
      expect(services.fakes.messages.calls).toContainEqual({
        key: "announce.stopAdded",
        params: { letter: "B", count: 2 },
      });
      session.removeStop(session.getSnapshot().stops[0]?.id ?? "");
      expect(services.fakes.messages.calls).toContainEqual({
        key: "announce.stopRemoved",
        params: { letter: "A" },
      });
    });
  });

  describe("the travel mode", () => {
    it("chooses a mode", () => {
      const { session } = setup();
      session.setMode("walk");
      expect(session.getSnapshot().mode).toBe("walk");
    });

    it("does nothing when the same mode is chosen again, and keeps the result", async () => {
      const { session } = withTwoStops();
      session.requestRoute();
      await flush();
      const before = session.getSnapshot();
      const listener = vi.fn();
      session.subscribe(listener);
      session.setMode("drive");
      expect(session.getSnapshot()).toBe(before);
      expect(listener).not.toHaveBeenCalled();
      expect(before.state.status).toBe("done");
    });

    it("goes back to idle when the mode changes, because the result is stale", async () => {
      const { session } = withTwoStops();
      session.requestRoute();
      await flush();
      session.setMode("cycle");
      expect(session.getSnapshot().state).toEqual({ status: "idle" });
    });
  });

  describe("getting a route", () => {
    it("needs a provider, and does nothing without one", async () => {
      const { session } = withTwoStops({ provider: () => undefined });
      session.requestRoute();
      session.requestArea(10);
      await flush();
      expect(session.getSnapshot().state).toEqual({ status: "idle" });
    });

    it("needs two stops", async () => {
      const { session, services } = setup();
      session.addStop(PARIS);
      session.requestRoute();
      await flush();
      expect(session.getSnapshot().state.status).toBe("idle");
      expect(services.fakes.routing.routeCalls).toHaveLength(0);
    });

    it("asks the service for the stops and mode, shows the result and announces it politely", async () => {
      const { session, services, spoken } = withTwoStops();
      session.setMode("walk");
      session.requestRoute();
      expect(session.getSnapshot().state).toEqual({
        status: "loading",
        request: "route",
      });
      await flush();
      expect(services.fakes.routing.routeCalls).toHaveLength(1);
      expect(services.fakes.routing.routeCalls[0]).toMatchObject({
        stops: [PARIS, BERLIN],
        mode: "walk",
      });
      const { state } = session.getSnapshot();
      expect(state.status === "done" && state.result.kind).toBe("route");
      expect(spoken).toHaveLength(1);
      expect(spoken[0]?.priority).toBe("polite");
      expect(spoken[0]?.text).toMatch(/^Route found, .+ walking$/);
    });

    it("asks the catalog for the mode and the route by key", async () => {
      const { session, services } = withTwoStops();
      session.setMode("walk");
      session.requestRoute();
      await flush();
      const { calls } = services.fakes.messages;
      expect(calls).toContainEqual({
        key: "directions.participle.walk",
        params: {},
      });
      expect(calls.map((call) => call.key)).toContain("announce.routeFound");
    });

    it("keeps each leg, with the totals and the stops it was found for", async () => {
      const { session, services } = withTwoStops();
      services.fakes.routing.setRoute({
        features: [
          {
            type: "Feature",
            geometry: {
              type: "LineString",
              coordinates: [
                [2.35, 48.85],
                [13.4, 52.5],
              ],
            },
            properties: { distanceMeters: 1050_000, durationSeconds: 36_000 },
          },
        ],
        distanceMeters: 1050_000,
        durationSeconds: 36_000,
      });
      session.requestRoute();
      await flush();
      const { state, stops } = session.getSnapshot();
      expect(state).toMatchObject({
        status: "done",
        result: {
          kind: "route",
          distance: 1050_000,
          duration: 36_000,
          mode: "drive",
          stops,
        },
      });
      expect(state.status === "done" && state.result).toHaveProperty("legs");
    });

    it("words the route in the units current when it arrives", async () => {
      let units: UnitSystem = "metric";
      const { session, services, spoken } = withTwoStops({
        units: () => units,
      });
      const held = services.fakes.routing.holdNextRoute();
      session.requestRoute();
      units = "imperial";
      held.resolve({ features: [], distanceMeters: 1609, durationSeconds: 60 });
      await flush();
      expect(spoken[0]?.text).toMatch(/mile/);
    });

    it("goes back to idle when a stop changes, because the result is stale", async () => {
      const { session } = withTwoStops();
      session.requestRoute();
      await flush();
      session.addStop(ROME);
      expect(session.getSnapshot().state).toEqual({ status: "idle" });
    });

    it("cancels a request that is running, aborts its signal and ignores its late answer", async () => {
      const { session, services, spoken } = withTwoStops();
      const held = services.fakes.routing.holdNextRoute();
      session.requestRoute();
      const signal = services.fakes.routing.routeCalls[0]?.signal;
      session.cancel();
      expect(signal?.aborted).toBe(true);
      expect(session.getSnapshot().state).toEqual({ status: "idle" });
      expect(spoken).toEqual([{ text: "Canceled", priority: "polite" }]);
      held.resolve(settled);
      await flush();
      expect(session.getSnapshot().state).toEqual({ status: "idle" });
      expect(spoken).toHaveLength(1);
    });

    it("ignores the answer of a service that does not stop when canceled", async () => {
      let answer: (found: typeof settled) => void = () => undefined;
      const stubborn: RoutingProvider = {
        route: () =>
          new Promise((resolve) => {
            answer = resolve;
          }),
        reachableArea: () => Promise.reject(new Error("not asked for")),
      };
      const { session, spoken } = withTwoStops({ provider: () => stubborn });
      session.requestRoute();
      session.cancel();
      spoken.length = 0;
      answer(settled);
      await flush();
      expect(session.getSnapshot().state).toEqual({ status: "idle" });
      expect(spoken).toEqual([]);
    });

    it("does nothing when there is no request to cancel", () => {
      const { session, spoken } = withTwoStops();
      const before = session.getSnapshot();
      session.cancel();
      expect(session.getSnapshot()).toBe(before);
      expect(spoken).toEqual([]);
    });

    it("does not cancel a result that is showing", async () => {
      const { session, spoken } = withTwoStops();
      session.requestRoute();
      await flush();
      spoken.length = 0;
      session.cancel();
      expect(session.getSnapshot().state.status).toBe("done");
      expect(spoken).toEqual([]);
    });

    it("drops a request when a stop changes while it runs", async () => {
      const { session, services, spoken } = withTwoStops();
      const held = services.fakes.routing.holdNextRoute();
      session.requestRoute();
      session.addStop(ROME);
      spoken.length = 0;
      held.resolve(settled);
      await flush();
      expect(session.getSnapshot().state).toEqual({ status: "idle" });
      expect(spoken).toEqual([]);
    });

    it("drops a request when the mode changes while it runs", async () => {
      const { session, services } = withTwoStops();
      const held = services.fakes.routing.holdNextRoute();
      session.requestRoute();
      session.setMode("walk");
      held.resolve(settled);
      await flush();
      expect(session.getSnapshot().state).toEqual({ status: "idle" });
    });

    it("lets a newer request replace one still running, and ignores the first's answer", async () => {
      const { session, services } = withTwoStops();
      const first = services.fakes.routing.holdNextRoute();
      session.requestRoute();
      session.requestRoute();
      first.resolve({ features: [], distanceMeters: 1, durationSeconds: 1 });
      await flush();
      const { state } = session.getSnapshot();
      expect(state.status === "done" && state.result.kind).toBe("route");
      expect(
        state.status === "done" &&
          state.result.kind === "route" &&
          state.result.distance,
      ).not.toBe(1);
    });

    it("reads the provider when the request is made", async () => {
      let provider: RoutingProvider | undefined;
      const services = createFakeServices();
      const { session } = withTwoStops({ provider: () => provider }, services);
      session.requestRoute();
      expect(session.getSnapshot().state.status).toBe("idle");
      provider = services.routing;
      session.requestRoute();
      await flush();
      expect(session.getSnapshot().state.status).toBe("done");
    });

    it.each([
      ["network", /not reachable/],
      ["rate-limited", /busy/],
      ["no-route", /No route found/],
      ["invalid", /cannot be used/],
      ["unsupported", /not available/],
      ["unauthorized", /Access to the routing service was refused/],
      ["server", /had a problem/],
    ] as const)(
      "shows a %s failure and announces it assertively",
      async (kind, text) => {
        const { session, services, spoken } = withTwoStops();
        services.fakes.routing.failWith(kind);
        session.requestRoute();
        await flush();
        expect(session.getSnapshot().state).toEqual({
          status: "error",
          request: "route",
          kind,
        });
        expect(spoken).toHaveLength(1);
        expect(spoken[0]?.priority).toBe("assertive");
        expect(spoken[0]?.text).toMatch(text);
      },
    );

    it("treats an unexpected failure as a network failure", async () => {
      const { session, services } = withTwoStops();
      const held = services.fakes.routing.holdNextRoute();
      session.requestRoute();
      held.reject(new Error("boom"));
      await flush();
      expect(session.getSnapshot().state).toMatchObject({
        status: "error",
        kind: "network",
      });
    });

    it("goes quiet, with no error, when the service reports an abort nobody asked for", async () => {
      const { session, services, spoken } = withTwoStops();
      const held = services.fakes.routing.holdNextRoute();
      session.requestRoute();
      held.reject(new RoutingError("aborted"));
      await flush();
      expect(session.getSnapshot().state).toEqual({ status: "idle" });
      expect(spoken).toEqual([]);
    });

    it("ignores the failure of a request that was canceled", async () => {
      const { session, services, spoken } = withTwoStops();
      const held = services.fakes.routing.holdNextRoute();
      session.requestRoute();
      session.cancel();
      spoken.length = 0;
      held.reject(new RoutingError("network"));
      await flush();
      expect(session.getSnapshot().state).toEqual({ status: "idle" });
      expect(spoken).toEqual([]);
    });

    it("retries the same request after a failure", async () => {
      const { session, services } = withTwoStops();
      services.fakes.routing.failWith("rate-limited");
      session.requestRoute();
      await flush();
      services.fakes.routing.clearFailure();
      session.retry();
      await flush();
      expect(session.getSnapshot().state.status).toBe("done");
      expect(services.fakes.routing.routeCalls).toHaveLength(2);
    });

    it("does nothing on retry when nothing has been asked", async () => {
      const { session, services } = withTwoStops();
      session.retry();
      await flush();
      expect(services.fakes.routing.routeCalls).toHaveLength(0);
      expect(session.getSnapshot().state.status).toBe("idle");
    });
  });

  describe("a travel time area", () => {
    it("asks for an area around the first stop and reports its size", async () => {
      const { session, services, spoken } = withTwoStops();
      session.requestArea(15);
      expect(session.getSnapshot().state).toEqual({
        status: "loading",
        request: "area",
        minutes: 15,
      });
      await flush();
      expect(services.fakes.routing.reachableAreaCalls[0]).toMatchObject({
        origin: PARIS,
        minutes: 15,
        mode: "drive",
      });
      const { state } = session.getSnapshot();
      expect(state.status === "done" && state.result).toMatchObject({
        kind: "area",
        minutes: 15,
        origin: PARIS,
      });
      expect(
        state.status === "done" && state.result.kind === "area"
          ? state.result.size
          : 0,
      ).toBeGreaterThan(0);
      expect(spoken[0]?.priority).toBe("polite");
      expect(spoken[0]?.text).toMatch(
        /^Area reachable within 15 minutes driving found, covering /,
      );
    });

    it("fails as unsupported for a provider that has no reachableArea, and still finds routes", async () => {
      const routesOnly = new FakeRoutingProvider({ reachableArea: false });
      const { session } = withTwoStops({ provider: () => routesOnly });
      session.requestArea(10);
      await flush();
      expect(session.getSnapshot().state).toEqual({
        status: "error",
        request: "area",
        minutes: 10,
        kind: "unsupported",
      });
      session.requestRoute();
      await flush();
      expect(session.getSnapshot().state.status).toBe("done");
    });

    it("needs a first stop", async () => {
      const { session, services } = setup();
      session.requestArea(10);
      await flush();
      expect(session.getSnapshot().state).toEqual({ status: "idle" });
      expect(services.fakes.routing.reachableAreaCalls).toHaveLength(0);
    });

    it("works from one stop, where a route needs two", async () => {
      const { session } = setup();
      session.addStop(PARIS);
      session.requestArea(10);
      await flush();
      expect(session.getSnapshot().state.status).toBe("done");
    });

    it("replaces a route and is replaced by the next route", async () => {
      const { session } = withTwoStops();
      session.requestRoute();
      await flush();
      session.requestArea(5);
      await flush();
      const area = session.getSnapshot().state;
      expect(area.status === "done" && area.result.kind).toBe("area");
      session.requestRoute();
      await flush();
      const route = session.getSnapshot().state;
      expect(route.status === "done" && route.result.kind).toBe("route");
    });

    it("words a missing area for the area, and retries it with the same minutes", async () => {
      const { session, services, spoken } = withTwoStops();
      services.fakes.routing.failWith("no-route");
      session.requestArea(30);
      await flush();
      expect(session.getSnapshot().state).toEqual({
        status: "error",
        request: "area",
        minutes: 30,
        kind: "no-route",
      });
      expect(spoken[0]?.text).toMatch(/Nothing reachable/);
      services.fakes.routing.clearFailure();
      session.retry();
      await flush();
      expect(services.fakes.routing.reachableAreaCalls).toHaveLength(2);
      expect(services.fakes.routing.reachableAreaCalls[1]).toMatchObject({
        minutes: 30,
      });
      expect(session.getSnapshot().state).toMatchObject({
        status: "done",
        result: { kind: "area", minutes: 30 },
      });
    });
  });

  describe("clearing", () => {
    it("removes the stops and the result and says so", async () => {
      const { session, spoken } = withTwoStops();
      session.requestRoute();
      await flush();
      spoken.length = 0;
      session.clear();
      expect(session.getSnapshot().stops).toEqual([]);
      expect(session.getSnapshot().state).toEqual({ status: "idle" });
      expect(spoken).toEqual([
        { text: "Directions cleared", priority: "polite" },
      ]);
    });

    it("stops a request that is running", async () => {
      const { session, services } = withTwoStops();
      const held = services.fakes.routing.holdNextRoute();
      session.requestRoute();
      session.clear();
      held.resolve(settled);
      await flush();
      expect(session.getSnapshot().state).toEqual({ status: "idle" });
    });

    it("forgets the request, so a retry asks for nothing", async () => {
      const { session, services } = withTwoStops();
      services.fakes.routing.failWith("network");
      session.requestRoute();
      await flush();
      session.clear();
      session.addStop(PARIS);
      session.addStop(BERLIN);
      services.fakes.routing.clearFailure();
      session.retry();
      await flush();
      expect(services.fakes.routing.routeCalls).toHaveLength(1);
      expect(session.getSnapshot().state.status).toBe("idle");
    });

    it("keeps the mode", () => {
      const { session } = withTwoStops();
      session.setMode("cycle");
      session.clear();
      expect(session.getSnapshot().mode).toBe("cycle");
    });
  });

  describe("disposing it", () => {
    it("aborts a request that is running without changing the snapshot or announcing", async () => {
      const { session, services, spoken } = withTwoStops();
      const held = services.fakes.routing.holdNextRoute();
      session.requestRoute();
      const signal = services.fakes.routing.routeCalls[0]?.signal;
      const loading = session.getSnapshot();
      session.dispose();
      expect(signal?.aborted).toBe(true);
      held.resolve(settled);
      await flush();
      expect(session.getSnapshot()).toBe(loading);
      expect(spoken).toEqual([]);
    });

    it("stays usable", async () => {
      const { session } = withTwoStops();
      session.dispose();
      session.requestRoute();
      await flush();
      expect(session.getSnapshot().state.status).toBe("done");
    });
  });
});
