// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  type DirectionStop,
  FakeRoutingProvider,
  MAX_DIRECTION_STOPS,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  createDirectionsSession,
  type DirectionsSession,
} from "./directionsSession";
import { readDirections } from "./directionsView";

const PARIS = { lat: 48.8566, lng: 2.3522 };

/** Every action {@link readDirections} hands on from the session, by name. */
const ACTIONS = [
  "addStop",
  "removeStop",
  "moveStop",
  "setMode",
  "requestRoute",
  "requestArea",
  "retry",
  "cancel",
  "clear",
] as const satisfies readonly (keyof DirectionsSession)[];

function setup() {
  const services = createFakeServices();
  const session = createDirectionsSession({
    provider: () => services.routing,
    announce: () => () => undefined,
    units: () => "metric",
  });
  return { session, services };
}

describe("readDirections", () => {
  it.each(ACTIONS)("hands on the session's own %s, not a copy", (name) => {
    const { session, services } = setup();

    const read = readDirections(
      session,
      session.getSnapshot(),
      services.routing,
    );

    expect(read[name]).toBe(session[name]);
  });

  it("hands on the snapshot and whether the host gave a routing provider", () => {
    const { session, services } = setup();
    session.addStop(PARIS, "Paris");
    const snapshot = session.getSnapshot();

    const available = readDirections(session, snapshot, services.routing);
    const unavailable = readDirections(session, snapshot, undefined);

    expect(available).toMatchObject({
      available: true,
      stops: snapshot.stops,
      mode: snapshot.mode,
      state: snapshot.state,
    });
    expect(unavailable.available).toBe(false);
  });

  it("says areas can be found when the provider has a reachableArea, and not when it has none", () => {
    const { session } = setup();
    const snapshot = session.getSnapshot();
    const routesOnly = new FakeRoutingProvider({ reachableArea: false });

    expect(
      readDirections(session, snapshot, new FakeRoutingProvider()),
    ).toMatchObject({ available: true, canFindAreas: true });
    expect(readDirections(session, snapshot, routesOnly)).toMatchObject({
      available: true,
      canFindAreas: false,
    });
    expect(readDirections(session, snapshot, undefined)).toMatchObject({
      available: false,
      canFindAreas: false,
    });
  });

  it("has no result until a request is done, and then the result of the request", () => {
    const { session, services } = setup();
    const idle = session.getSnapshot();
    const result = { kind: "route", features: [] } as never;
    const done = {
      ...idle,
      state: { status: "done", result },
    } as ReturnType<DirectionsSession["getSnapshot"]>;

    expect(readDirections(session, idle, services.routing).result).toBeNull();
    expect(readDirections(session, done, services.routing).result).toBe(result);
  });

  it("says another stop fits until the list is full", () => {
    const { session, services } = setup();
    const snapshot = session.getSnapshot();
    const full = Array.from({ length: MAX_DIRECTION_STOPS }, (_, index) => ({
      id: `stop-${index}`,
      position: PARIS,
    })) as readonly DirectionStop[];

    expect(readDirections(session, snapshot, services.routing).canAddStop).toBe(
      true,
    );
    expect(
      readDirections(session, { ...snapshot, stops: full }, services.routing)
        .canAddStop,
    ).toBe(false);
  });
});
