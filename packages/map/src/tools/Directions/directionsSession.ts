// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  addStop,
  announceAreaFound,
  announceDirectionsCleared,
  announceRouteFound,
  announceRoutingCanceled,
  announceRoutingError,
  announceStopAdded,
  announceStopLimit,
  announceStopMoved,
  announceStopRemoved,
  type DirectionStop,
  type LatLng,
  MAX_DIRECTION_STOPS,
  type Message,
  moveStop,
  type ReachableAreaFeature,
  type RouteLeg,
  RoutingError,
  type RoutingErrorKind,
  type RoutingProvider,
  type RoutingRequestKind,
  reachableAreaSize,
  removeStop,
  canAddStop as stopsHaveRoom,
  type TravelMode,
  type UnitSystem,
} from "@mapcairn/core";
import {
  createAbortable,
  createSessionStore,
} from "../../session/sessionPlumbing";
import type { Announce, AnnounceOptions } from "../../ui/LiveRegion";

/** The failures a person is told about. A canceled request is never one of them. */
export type DirectionsFailure = Exclude<RoutingErrorKind, "aborted">;

/** A route that is on the map. */
export interface RouteOutcome {
  /** Tells a route from an {@link AreaOutcome}. */
  readonly kind: "route";
  /** How the route travels: `walk`, `cycle` or `drive`. */
  readonly mode: TravelMode;
  /** The stops it was found for, in order. */
  readonly stops: readonly DirectionStop[];
  /** One line for each pair of consecutive stops. */
  readonly legs: readonly RouteLeg[];
  /** The whole route's length, in meters. */
  readonly distance: number;
  /** The whole route's travel time, in seconds. */
  readonly duration: number;
}

/** A travel-time area that is on the map. */
export interface AreaOutcome {
  /** Tells an area from a {@link RouteOutcome}. */
  readonly kind: "area";
  /** How the area was worked out: `walk`, `cycle` or `drive`. */
  readonly mode: TravelMode;
  /** The travel time the area covers, in minutes. */
  readonly minutes: number;
  /** Where the area is reachable from: the first stop. */
  readonly origin: LatLng;
  /** The reachable area as map features, ready to draw. */
  readonly features: readonly ReachableAreaFeature[];
  /** The ground area, in square meters. */
  readonly size: number;
}

/** What the directions tool has put on the map. */
export type DirectionsOutcome = RouteOutcome | AreaOutcome;

/** Where the directions tool stands. Exactly one of these is true at a time. */
export type DirectionsState =
  | { readonly status: "idle" }
  | {
      readonly status: "loading";
      readonly request: RoutingRequestKind;
      /** The travel time of an area request, so its button can show it is working. */
      readonly minutes?: number;
    }
  | { readonly status: "done"; readonly result: DirectionsOutcome }
  | {
      readonly status: "error";
      readonly request: RoutingRequestKind;
      /** The travel time of an area request, so Try again can hand focus back to its button. */
      readonly minutes?: number;
      readonly kind: DirectionsFailure;
    };

/** What a directions session holds. Replaced, never changed, so a change can be seen by identity. */
export interface DirectionsSnapshot {
  /** The stops, in order. */
  readonly stops: readonly DirectionStop[];
  /** How the next request travels. */
  readonly mode: TravelMode;
  /** Whether a request is idle, running, done or failed. */
  readonly state: DirectionsState;
}

/**
 * What a directions session reads each time it needs it, so a caller can hand
 * over the latest value (a provider, the units, the announcer) without
 * rebuilding the session.
 */
export interface DirectionsSessionInputs {
  /** The routing service, or undefined when the host provides none. */
  readonly provider: () => RoutingProvider | undefined;
  /** Speaks a message through the app-wide announcer. */
  readonly announce: () => Announce;
  /** The units a route or area is worded in, read when the answer arrives. */
  readonly units: () => UnitSystem;
}

/** A set of directions that can be observed, and the actions that change it. */
export interface DirectionsSession {
  /** The current snapshot; the same object until something changes. */
  readonly getSnapshot: () => DirectionsSnapshot;
  /** Calls `listener` after each change. Returns how to stop. */
  readonly subscribe: (listener: () => void) => () => void;
  /** Adds a stop at the end, naming it when `label` is given. Says so when the list is full. */
  readonly addStop: (position: LatLng, label?: string) => void;
  /** Removes the stop with this id. */
  readonly removeStop: (id: string) => void;
  /** Moves a stop one place earlier (`-1`) or later (`1`). */
  readonly moveStop: (id: string, direction: -1 | 1) => void;
  /** Chooses how to travel. A different mode clears the result, which was for the old one. */
  readonly setMode: (mode: TravelMode) => void;
  /** Asks the service for a route through the stops. Needs at least two. */
  readonly requestRoute: () => void;
  /** Asks the service for the area reachable from the first stop within `minutes`. A provider with no `reachableArea` fails it as `unsupported`; the panel offers no area then. */
  readonly requestArea: (minutes: number) => void;
  /** Asks again for the request that failed. */
  readonly retry: () => void;
  /** Stops a request that is running. */
  readonly cancel: () => void;
  /** Removes every stop and the result, and stops a request that is running. */
  readonly clear: () => void;
  /** Aborts a request that is running without changing the snapshot; the session stays usable. */
  readonly dispose: () => void;
}

type Request =
  | { readonly kind: "route" }
  | { readonly kind: "area"; readonly minutes: number };

const IDLE: DirectionsState = { status: "idle" };

const POLITE = { priority: "polite" } as const;
const ASSERTIVE = { priority: "assertive" } as const;

/** Asks the service for what `request` describes, and shapes the answer as an outcome. */
async function find(
  service: RoutingProvider,
  request: Request,
  places: readonly DirectionStop[],
  mode: TravelMode,
  signal: AbortSignal,
): Promise<DirectionsOutcome> {
  if (request.kind === "route") {
    const found = await service.route({
      stops: places.map((stop) => stop.position),
      mode,
      signal,
    });
    return {
      kind: "route",
      mode,
      stops: places,
      legs: found.features,
      distance: found.distanceMeters,
      duration: found.durationSeconds,
    };
  }
  const origin = places[0]?.position as LatLng;
  if (service.reachableArea === undefined) {
    throw new RoutingError("unsupported", "The provider finds no areas.");
  }
  const found = await service.reachableArea({
    origin,
    minutes: request.minutes,
    mode,
    signal,
  });
  return {
    kind: "area",
    mode,
    minutes: request.minutes,
    origin,
    features: found.features,
    size: reachableAreaSize(found.features),
  };
}

/** The announcement for a route or area that has been found. */
function describeOutcome(
  outcome: DirectionsOutcome,
  units: UnitSystem,
): Message {
  return outcome.kind === "route"
    ? announceRouteFound(
        outcome.distance,
        outcome.duration,
        outcome.mode,
        units,
      )
    : announceAreaFound(outcome.minutes, outcome.size, outcome.mode, units);
}

/**
 * The state of one set of directions: the stops, the travel mode and the
 * route or travel-time area the service found for them, with the requests
 * cancelable and nothing stored. A request is sent only when asked
 * (`requestRoute`, `requestArea`, `retry`), never as stops change.
 *
 * @remarks A result belongs to the stops and mode it was found for, so
 *   changing either goes back to idle: a line that no longer matches the
 *   stops is never left on the map. One request runs at a time; a newer one
 *   replaces it, and the answer to a replaced or canceled request is ignored.
 *   Outcomes are announced through the announcer, errors assertively. Any
 *   failure the service does not describe is a `network` failure. Nothing here
 *   reads the DOM.
 */
export function createDirectionsSession(
  inputs: DirectionsSessionInputs,
): DirectionsSession {
  const { getSnapshot, subscribe, show } =
    createSessionStore<DirectionsSnapshot>({
      stops: [],
      mode: "drive",
      state: IDLE,
    });
  const inFlight = createAbortable();
  let lastRequest: Request | null = null;
  let nextId = 0;

  function say(said: Message, options: AnnounceOptions): void {
    inputs.announce()(said, options);
  }

  /** A result belongs to its stops and mode, so a change of either ends the request and the result. */
  function showChanged(change: Partial<DirectionsSnapshot>): void {
    inFlight.abort();
    show({ ...getSnapshot(), ...change, state: IDLE });
  }

  async function run(request: Request): Promise<void> {
    const service = inputs.provider();
    const { stops: places, mode } = getSnapshot();
    const startable =
      request.kind === "route" ? places.length >= 2 : places.length >= 1;
    if (!service || !startable) {
      return;
    }
    const own = inFlight.next();
    lastRequest = request;
    show({
      ...getSnapshot(),
      state:
        request.kind === "area"
          ? { status: "loading", request: "area", minutes: request.minutes }
          : { status: "loading", request: "route" },
    });
    try {
      const outcome = await find(service, request, places, mode, own.signal);
      if (own.signal.aborted) {
        return;
      }
      show({ ...getSnapshot(), state: { status: "done", result: outcome } });
      say(describeOutcome(outcome, inputs.units()), POLITE);
    } catch (error) {
      if (own.signal.aborted) {
        return;
      }
      const kind: RoutingErrorKind =
        error instanceof RoutingError ? error.kind : "network";
      if (kind === "aborted") {
        show({ ...getSnapshot(), state: IDLE });
        return;
      }
      show({
        ...getSnapshot(),
        state:
          request.kind === "area"
            ? {
                status: "error",
                request: "area",
                minutes: request.minutes,
                kind,
              }
            : { status: "error", request: "route", kind },
      });
      say(announceRoutingError(kind, request.kind), ASSERTIVE);
    }
  }

  return {
    getSnapshot,
    subscribe,
    addStop(position, label) {
      if (!stopsHaveRoom(getSnapshot().stops)) {
        say(announceStopLimit(MAX_DIRECTION_STOPS), POLITE);
        return;
      }
      nextId += 1;
      const stop: DirectionStop =
        label === undefined
          ? { id: `stop-${nextId}`, position }
          : { id: `stop-${nextId}`, position, label };
      const stops = addStop(getSnapshot().stops, stop);
      showChanged({ stops });
      say(announceStopAdded(stops.length - 1, stops.length), POLITE);
    },
    removeStop(id) {
      const current = getSnapshot().stops;
      const index = current.findIndex((stop) => stop.id === id);
      const stops = removeStop(current, id);
      if (stops === current) {
        return;
      }
      showChanged({ stops });
      say(announceStopRemoved(index), POLITE);
    },
    moveStop(id, direction) {
      const stops = moveStop(getSnapshot().stops, id, direction);
      if (stops === getSnapshot().stops) {
        return;
      }
      showChanged({ stops });
      const index = stops.findIndex((stop) => stop.id === id);
      say(announceStopMoved(index, stops.length), POLITE);
    },
    setMode(mode) {
      if (getSnapshot().mode === mode) {
        return;
      }
      showChanged({ mode });
    },
    requestRoute() {
      void run({ kind: "route" });
    },
    requestArea(minutes) {
      void run({ kind: "area", minutes });
    },
    retry() {
      if (lastRequest) {
        void run(lastRequest);
      }
    },
    cancel() {
      if (getSnapshot().state.status !== "loading") {
        return;
      }
      inFlight.abort();
      show({ ...getSnapshot(), state: IDLE });
      say(announceRoutingCanceled(), POLITE);
    },
    clear() {
      showChanged({ stops: [] });
      lastRequest = null;
      say(announceDirectionsCleared(), POLITE);
    },
    dispose: inFlight.abort,
  };
}
