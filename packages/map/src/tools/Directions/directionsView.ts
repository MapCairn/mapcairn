// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type DirectionStop,
  type LatLng,
  type RoutingProvider,
  canAddStop as stopsHaveRoom,
  type TravelMode,
} from "@mapcairn/core";
import type {
  DirectionsOutcome,
  DirectionsSession,
  DirectionsState,
} from "./directionsSession";

export type {
  AreaOutcome,
  DirectionsFailure,
  DirectionsOutcome,
  DirectionsState,
  RouteOutcome,
} from "./directionsSession";

/** What {@link readDirections} returns. */
export interface DirectionsView {
  /** Whether the host provides a routing service. Without one the tool is not offered. */
  readonly available: boolean;
  /** Whether the provider can find travel time areas. Without that the tool offers none. */
  readonly canFindAreas: boolean;
  /** The stops, in order. */
  readonly stops: readonly DirectionStop[];
  /** How the next request travels. Changing it clears the result. */
  readonly mode: TravelMode;
  /** Whether a request is idle, running, done or failed. */
  readonly state: DirectionsState;
  /** The route or area on the map, or null. */
  readonly result: DirectionsOutcome | null;
  /** Whether another stop fits. */
  readonly canAddStop: boolean;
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
  /** Asks the service for the area reachable from the first stop within `minutes`. */
  readonly requestArea: (minutes: number) => void;
  /** Asks again for the request that failed. */
  readonly retry: () => void;
  /** Stops a request that is running. */
  readonly cancel: () => void;
  /** Removes every stop and the result, and stops a request that is running. */
  readonly clear: () => void;
}

/**
 * The state of one set of directions: the snapshot the `DirectionsSession`
 * holds now, and whether the host gave a routing provider. The session holds
 * the stops, the travel mode, the request and its abort, and the
 * announcements; the mount aborts a request that is running when the map is
 * removed.
 */
export function readDirections(
  session: DirectionsSession,
  { stops, mode, state }: ReturnType<DirectionsSession["getSnapshot"]>,
  routing: RoutingProvider | undefined,
): DirectionsView {
  return {
    available: routing !== undefined,
    canFindAreas: routing?.reachableArea !== undefined,
    stops,
    mode,
    state,
    result: state.status === "done" ? state.result : null,
    canAddStop: stopsHaveRoom(stops),
    addStop: session.addStop,
    removeStop: session.removeStop,
    moveStop: session.moveStop,
    setMode: session.setMode,
    requestRoute: session.requestRoute,
    requestArea: session.requestArea,
    retry: session.retry,
    cancel: session.cancel,
    clear: session.clear,
  };
}
