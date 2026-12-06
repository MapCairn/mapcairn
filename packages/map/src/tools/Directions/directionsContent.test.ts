// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  AREA_MINUTES,
  createFakeServices,
  type DirectionStop,
  formatLatLng,
  formatMessage,
  type Message,
  TRAVEL_MODES,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  areaButton,
  areaOptions,
  errorContent,
  loadingText,
  modeOptions,
  panelContent,
  panelStatus,
  resultContent,
  routeBusy,
  stopRows,
  stopsContent,
} from "./directionsContent";
import type {
  AreaOutcome,
  DirectionsState,
  RouteOutcome,
} from "./directionsSession";

const PARIS = { lat: 48.8566, lng: 2.3522 };
const BERLIN = { lat: 52.52, lng: 13.405 };

const STOPS: readonly DirectionStop[] = [
  { id: "stop-1", position: PARIS, label: "Paris" },
  { id: "stop-2", position: BERLIN },
  { id: "stop-3", position: PARIS },
];

function setup() {
  const services = createFakeServices();
  const messages = services.messages;
  const format = (said: Message) => formatMessage(messages, said);
  return { messages, format, calls: services.fakes.messages.calls };
}

const leg = (distance: number, duration: number) => ({
  type: "Feature" as const,
  geometry: {
    type: "LineString" as const,
    coordinates: [
      [2, 48],
      [3, 49],
    ],
  },
  properties: { distance, duration },
});

const route = (legs: number): RouteOutcome => ({
  kind: "route",
  mode: "walk",
  stops: STOPS.slice(0, legs + 1),
  legs: Array.from({ length: legs }, (_, index) =>
    leg(1500 + index * 500, 600 + index * 60),
  ),
  distance: 3500,
  duration: 1260,
});

const area: AreaOutcome = {
  kind: "area",
  mode: "cycle",
  minutes: 15,
  origin: PARIS,
  features: [],
  size: 2_500_000,
};

describe("stopRows", () => {
  it("gives each stop its letter, its screen reader prefix and its name", () => {
    const { messages } = setup();
    const rows = stopRows(messages, STOPS);
    expect(rows.map((row) => row.letter)).toEqual(["A", "B", "C"]);
    expect(rows.map((row) => row.id)).toEqual(["stop-1", "stop-2", "stop-3"]);
    expect(rows[0]?.prefix).toBe("Stop A:");
    expect(rows[1]?.prefix).toBe("Stop B:");
  });

  it("names a stop by its label, and an unnamed one by its coordinates, kept as a figure", () => {
    const { messages } = setup();
    const rows = stopRows(messages, STOPS);
    expect(rows[0]?.name).toEqual({ text: "Paris", figure: false });
    expect(rows[1]?.name).toEqual({
      text: "52.5200, 13.4050",
      figure: true,
    });
  });

  it("writes the coordinates of an unnamed stop shorter than the pin's, to about ten metres", () => {
    const { messages } = setup();
    const [row] = stopRows(messages, [
      { id: "tapped", position: { lat: -33.679213, lng: 18.420004 } },
    ]);
    expect(row?.name.text).toBe("-33.6792, 18.4200");
    expect(row?.name.text.length).toBeLessThan(
      formatLatLng({ lat: -33.679213, lng: 18.420004 }).length,
    );
  });

  it("names each button for its stop", () => {
    const { messages } = setup();
    const [first] = stopRows(messages, STOPS);
    expect(first?.moveUp.label).toBe("Move stop A up");
    expect(first?.moveDown.label).toBe("Move stop A down");
    expect(first?.remove.label).toBe("Remove stop A");
  });

  it("disables moving the first stop earlier and the last stop later, and nothing else", () => {
    const { messages } = setup();
    const rows = stopRows(messages, STOPS);
    expect(rows.map((row) => row.moveUp.disabled)).toEqual([
      true,
      false,
      false,
    ]);
    expect(rows.map((row) => row.moveDown.disabled)).toEqual([
      false,
      false,
      true,
    ]);
  });

  it("disables both moves for a lone stop", () => {
    const { messages } = setup();
    const [only] = stopRows(messages, STOPS.slice(0, 1));
    expect(only?.moveUp.disabled).toBe(true);
    expect(only?.moveDown.disabled).toBe(true);
  });

  it("has no rows without stops", () => {
    const { messages } = setup();
    expect(stopRows(messages, [])).toEqual([]);
  });

  it("asks the catalogue by key, with the stop's letter", () => {
    const { messages, calls } = setup();
    stopRows(messages, STOPS.slice(0, 1));
    expect(calls).toContainEqual({
      key: "tools.directions.stopPrefix",
      params: { letter: "A" },
    });
    expect(calls).toContainEqual({
      key: "tools.directions.moveUp",
      params: { letter: "A" },
    });
    expect(calls).toContainEqual({
      key: "tools.directions.moveDown",
      params: { letter: "A" },
    });
    expect(calls).toContainEqual({
      key: "tools.directions.remove",
      params: { letter: "A" },
    });
  });
});

describe("stopsContent", () => {
  it("words the heading, the hint and the button for the stops and the rows", () => {
    const { messages } = setup();
    const content = stopsContent(messages, STOPS, {
      full: false,
      hasPin: false,
    });
    expect(content.heading).toBe("Stops");
    expect(content.hint).toBe("Tap the map to add a stop.");
    expect(content.hint).not.toContain(content.addAtCentre);
    expect(content.addAtCentre).toBe("Add stop at map centre");
    expect(content.rows).toEqual(stopRows(messages, STOPS));
  });

  it("offers the dropped pin only when there is one", () => {
    const { messages } = setup();
    expect(
      stopsContent(messages, [], { full: false, hasPin: false }).addPin,
    ).toBeNull();
    expect(
      stopsContent(messages, [], { full: false, hasPin: true }).addPin,
    ).toBe("Add dropped pin");
  });

  it("says the list is full, and disables adding, only when it is", () => {
    const { messages } = setup();
    const open = stopsContent(messages, STOPS, { full: false, hasPin: true });
    expect(open.full).toBe(false);
    expect(open.fullHint).toBeNull();
    const full = stopsContent(messages, STOPS, { full: true, hasPin: true });
    expect(full.full).toBe(true);
    expect(full.fullHint).toMatch(/\d+/);
  });

  it("asks the catalogue by key", () => {
    const { messages, calls } = setup();
    stopsContent(messages, [], { full: true, hasPin: true });
    for (const key of [
      "tools.directions.stops",
      "tools.directions.stopsHint",
      "tools.directions.addAtCentre",
      "tools.directions.addPin",
      "tools.directions.full",
    ]) {
      expect(calls.map((call) => call.key)).toContain(key);
    }
  });
});

describe("modeOptions", () => {
  it("offers every way of travelling, worded by the catalogue", () => {
    const { format } = setup();
    const options = modeOptions(format);
    expect(options.map((option) => option.value)).toEqual([...TRAVEL_MODES]);
    expect(options.map((option) => option.label)).toEqual([
      "Drive",
      "Walk",
      "Cycle",
    ]);
  });

  it("asks the catalogue for each mode's label by key", () => {
    const { format, calls } = setup();
    modeOptions(format);
    expect(calls).toContainEqual({
      key: "directions.mode.walk",
      params: {},
    });
  });
});

describe("areaOptions", () => {
  it("offers each travel time with its short label and the longer one a screen reader hears", () => {
    const { messages } = setup();
    const options = areaOptions(messages);
    expect(options.map((option) => option.minutes)).toEqual([...AREA_MINUTES]);
    expect(options[0]?.label).toBe(`${AREA_MINUTES[0]} min`);
    expect(options[0]?.description).toBe(
      `Show the area reachable within ${AREA_MINUTES[0]} minutes`,
    );
  });
});

describe("routeBusy and areaButton", () => {
  const loadingRoute: DirectionsState = {
    status: "loading",
    request: "route",
  };
  const loadingArea: DirectionsState = {
    status: "loading",
    request: "area",
    minutes: 15,
  };
  const done = (result: RouteOutcome | AreaOutcome): DirectionsState => ({
    status: "done",
    result,
  });

  it("shows Get route as busy only while a route is being found", () => {
    expect(routeBusy(loadingRoute)).toBe(true);
    expect(routeBusy(loadingArea)).toBe(false);
    expect(routeBusy({ status: "idle" })).toBe(false);
    expect(routeBusy(done(route(1)))).toBe(false);
  });

  it("shows only the travel time being found as busy", () => {
    expect(areaButton(loadingArea, 15)).toEqual({
      busy: true,
      pressed: false,
    });
    expect(areaButton(loadingArea, 30).busy).toBe(false);
    expect(areaButton(loadingRoute, 15).busy).toBe(false);
  });

  it("shows only the travel time on the map as pressed", () => {
    expect(areaButton(done(area), 15)).toEqual({ busy: false, pressed: true });
    expect(areaButton(done(area), 30).pressed).toBe(false);
    expect(areaButton(done(route(1)), 15).pressed).toBe(false);
    expect(areaButton({ status: "idle" }, 15).pressed).toBe(false);
  });
});

describe("loadingText", () => {
  it("says which request is being made", () => {
    const { messages } = setup();
    expect(loadingText(messages, "route")).toBe("Finding a route...");
    expect(loadingText(messages, "area")).toBe("Finding the area...");
  });
});

describe("errorContent", () => {
  it("words the failure for its request", () => {
    const { format } = setup();
    expect(errorContent(format, "no-route", "route").message).toMatch(
      /No route was found/,
    );
    expect(errorContent(format, "no-route", "area").message).toMatch(
      /Nothing is reachable/,
    );
  });

  it("offers Try again only for a service that may answer next time", () => {
    const { format } = setup();
    expect(errorContent(format, "network", "route").retryable).toBe(true);
    expect(errorContent(format, "rate-limited", "area").retryable).toBe(true);
    expect(errorContent(format, "no-route", "route").retryable).toBe(false);
    expect(errorContent(format, "invalid", "route").retryable).toBe(false);
    expect(errorContent(format, "unsupported", "area").retryable).toBe(false);
  });

  it("asks the catalogue by key", () => {
    const { format, calls } = setup();
    errorContent(format, "no-route", "route");
    expect(calls).toContainEqual({ key: "error.routing.noRoute", params: {} });
  });
});

describe("resultContent for a route", () => {
  it("fills the distance and the time into one line, as separate slots", () => {
    const { messages, format } = setup();
    const content = resultContent(messages, format, route(1), "metric");
    expect(content.kind).toBe("route");
    expect(content.figures.template).toBe("{distance}, {duration}");
    expect(content.figures.slots).toEqual({
      distance: "3.5 km",
      duration: "21 min",
    });
  });

  it("words the distance in the units it is given", () => {
    const { messages, format } = setup();
    const content = resultContent(messages, format, route(1), "imperial");
    expect(content.figures.slots.distance).toMatch(/mi$/);
  });

  it("says the travel mode once and through how many stops", () => {
    const { messages, format } = setup();
    const content = resultContent(messages, format, route(2), "metric");
    expect(content.kind === "route" && content.summary).toBe(
      "Walk, through 3 stops.",
    );
  });

  it("lists each leg only when there is more than one", () => {
    const { messages, format } = setup();
    const single = resultContent(messages, format, route(1), "metric");
    expect(single.kind === "route" && single.legs).toBeNull();
    const several = resultContent(messages, format, route(2), "metric");
    expect(several.kind === "route" && several.legs?.label).toBe("Legs");
  });

  it("writes each leg from one stop's letter to the next, with its figures in slots", () => {
    const { messages, format } = setup();
    const content = resultContent(messages, format, route(2), "metric");
    const items = content.kind === "route" ? (content.legs?.items ?? []) : [];
    expect(items).toHaveLength(2);
    expect(items[0]?.template).toBe("A to B: {distance}, {duration}");
    expect(items[0]?.slots).toEqual({ distance: "1.5 km", duration: "10 min" });
    expect(items[1]?.template).toBe("B to C: {distance}, {duration}");
    expect(items[1]?.slots).toEqual({ distance: "2 km", duration: "11 min" });
  });

  it("asks the catalogue by key and parameters", () => {
    const { messages, format, calls } = setup();
    resultContent(messages, format, route(2), "metric");
    expect(calls).toContainEqual({
      key: "tools.directions.leg",
      params: {
        from: "A",
        to: "B",
        distance: "{distance}",
        duration: "{duration}",
      },
    });
    expect(calls).toContainEqual({
      key: "tools.directions.routeSummary",
      params: { mode: "Walk", how: "walking", count: 3 },
    });
  });
});

describe("resultContent for an area", () => {
  it("fills the travel time and how it was worked out into one line", () => {
    const { messages, format } = setup();
    const content = resultContent(messages, format, area, "metric");
    expect(content.kind).toBe("area");
    expect(content.figures.template).toBe("{minutes} cycling");
    expect(content.figures.slots).toEqual({ minutes: "15 min" });
  });

  it("says how big the area is, in the units it is given", () => {
    const { messages, format } = setup();
    const metric = resultContent(messages, format, area, "metric");
    expect(metric.kind === "area" && metric.reach.template).toBe(
      "Reaches an area of {area} from stop A.",
    );
    expect(metric.kind === "area" && metric.reach.slots.area).toBe("2.5 km²");
    const imperial = resultContent(messages, format, area, "imperial");
    expect(imperial.kind === "area" && imperial.reach.slots.area).toBe(
      "618 ac",
    );
  });

  it("asks the catalogue by key and parameters", () => {
    const { messages, format, calls } = setup();
    resultContent(messages, format, area, "metric");
    expect(calls).toContainEqual({
      key: "tools.directions.reachesArea",
      params: { area: "{area}" },
    });
    expect(calls).toContainEqual({
      key: "common.followedBy",
      params: { first: "{minutes}", second: "cycling" },
    });
  });
});

describe("panelContent", () => {
  it("looks up every fixed word of the panel by key", () => {
    const { messages, format } = setup();

    expect(panelContent(messages, format, undefined)).toEqual({
      routeHeading: "Route",
      travelMode: "Travel mode",
      modes: modeOptions(format),
      getRoute: "Get route",
      cancel: "Cancel",
      needTwo: "Add at least two stops to get a route.",
      areaHeading: messages.t("tools.directions.areaHeading", {}),
      areaHint: messages.t("tools.directions.areaHint", {}),
      areas: areaOptions(messages),
      note: messages.t("tools.directions.note", {}),
      tryAgain: "Try again",
      clear: "Clear directions",
    });
  });

  it("takes the host's own note in place of the catalogue's", () => {
    const { messages, format, calls } = setup();

    expect(panelContent(messages, format, "Sends the stops.").note).toBe(
      "Sends the stops.",
    );
    expect(calls.map((call) => call.key)).not.toContain(
      "tools.directions.note",
    );
  });
});

describe("panelStatus", () => {
  const status = (state: DirectionsState) => {
    const { messages, format } = setup();
    return panelStatus(messages, format, state, "metric");
  };

  it("shows nothing while idle", () => {
    expect(status({ status: "idle" })).toEqual({ kind: "none" });
  });

  it("says what is being found while a request runs", () => {
    expect(status({ status: "loading", request: "area", minutes: 5 })).toEqual({
      kind: "loading",
      text: loadingText(setup().messages, "area"),
    });
  });

  it("words a failure for its request", () => {
    expect(
      status({ status: "error", request: "route", kind: "network" }),
    ).toEqual({
      kind: "error",
      error: errorContent(setup().format, "network", "route"),
    });
  });

  it("words a result in the units given", () => {
    const { messages, format } = setup();
    const state: DirectionsState = { status: "done", result: area };

    expect(panelStatus(messages, format, state, "imperial")).toEqual({
      kind: "result",
      content: resultContent(messages, format, area, "imperial"),
    });
  });
});
