// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { FakeMapAdapter, FakeRoutingFailure } from "@mapcairn/core";
import { byTestId, pressButton, pressTestId, untilShown } from "../drive";
import type { Scenario, Steps } from "../scenario";

/** How far the map is moved between two stops, in pixels, so the stops are not the same place. */
const BETWEEN_STOPS_PX = 6;

/** The travel time the area state asks for, in minutes, one of the buttons the panel offers. */
const AREA_MINUTES = 10;

/** Opens the Directions panel. */
async function openPanel({ element }: Steps): Promise<void> {
  await pressButton(element, "chrome.bar.directions");
  await untilShown(element, "directions-panel");
}

/** Adds a stop at the map's centre. */
async function addStop(element: HTMLElement): Promise<void> {
  await pressTestId(element, "directions-add-centre");
}

/** Opens the panel and adds two stops with the map moved between them. */
async function twoStops(steps: Steps): Promise<void> {
  await openPanel(steps);
  await addStop(steps.element);
  (steps.services.fakes.maps[0] as FakeMapAdapter).panBy(BETWEEN_STOPS_PX, 0);
  await addStop(steps.element);
}

/** A route that fails for the reason given. */
function failing(kind: FakeRoutingFailure): Scenario {
  return {
    tools: "directions",
    script: ({ fakes }) => fakes.routing.failWith(kind),
    play: async (steps) => {
      await twoStops(steps);
      await pressTestId(steps.element, "directions-get-route");
      await byTestId(steps.element, "directions-error");
    },
  };
}

/** The states of a failed request, one for each way the routing provider can fail. */
export const DIRECTIONS_ERRORS: Readonly<Record<FakeRoutingFailure, Scenario>> =
  {
    network: failing("network"),
    invalid: failing("invalid"),
    "no-route": failing("no-route"),
    "rate-limited": failing("rate-limited"),
    unsupported: failing("unsupported"),
    unauthorised: failing("unauthorised"),
    server: failing("server"),
  };

/** The states of the directions tool. */
export const DIRECTIONS_SCENARIOS = {
  Empty: {
    tools: "directions",
    play: openPanel,
  },
  OneStop: {
    tools: "directions",
    play: async (steps) => {
      await openPanel(steps);
      await addStop(steps.element);
    },
  },
  Loading: {
    tools: "directions",
    script: ({ fakes }) => {
      fakes.routing.holdNextRoute();
    },
    play: async (steps) => {
      await twoStops(steps);
      await pressTestId(steps.element, "directions-get-route");
      await byTestId(steps.element, "directions-loading");
    },
  },
  Routed: {
    tools: "directions",
    play: async (steps) => {
      await twoStops(steps);
      await pressTestId(steps.element, "directions-get-route");
      await byTestId(steps.element, "directions-result");
    },
  },
  ReachableArea: {
    tools: "directions",
    play: async (steps) => {
      await openPanel(steps);
      await addStop(steps.element);
      await pressTestId(steps.element, `directions-area-${AREA_MINUTES}`);
      await byTestId(steps.element, "directions-result");
    },
  },
  NetworkError: DIRECTIONS_ERRORS.network,
  InvalidRequest: DIRECTIONS_ERRORS.invalid,
  NoRoute: DIRECTIONS_ERRORS["no-route"],
  RateLimited: DIRECTIONS_ERRORS["rate-limited"],
  AccessRefused: DIRECTIONS_ERRORS.unauthorised,
  ServerError: DIRECTIONS_ERRORS.server,
  UnsupportedMode: DIRECTIONS_ERRORS.unsupported,
} as const satisfies Record<string, Scenario>;
