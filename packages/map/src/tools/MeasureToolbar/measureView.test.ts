// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices, type LatLng } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  createMeasureSession,
  type MeasureSession,
  measureReadout,
} from "./measureSession";
import { readMeasure } from "./measureView";

const ORIGIN: LatLng = { lat: 0, lng: 0 };
const ONE_DEGREE_EAST: LatLng = { lat: 0, lng: 1 };

/** Every action {@link readMeasure} hands on from the session, by name. */
const ACTIONS = [
  "addPoint",
  "movePoint",
  "undo",
  "clear",
  "setMode",
] as const satisfies readonly (keyof MeasureSession)[];

function setup() {
  const { messages } = createFakeServices();
  const session = createMeasureSession({
    announce: () => () => undefined,
    units: "metric",
  });
  return { session, messages };
}

describe("readMeasure", () => {
  it.each(ACTIONS)("hands on the session's own %s, not a copy", (name) => {
    const { session, messages } = setup();

    const read = readMeasure(
      session,
      session.getSnapshot(),
      "metric",
      messages,
    );

    expect(read[name]).toBe(session[name]);
  });

  it("hands on the snapshot and words the total in the units and the messages it is given", () => {
    const { session, messages } = setup();
    session.addPoint(ORIGIN);
    session.addPoint(ONE_DEGREE_EAST);
    const snapshot = session.getSnapshot();

    const metric = readMeasure(session, snapshot, "metric", messages);
    const imperial = readMeasure(session, snapshot, "imperial", messages);

    expect(metric).toMatchObject({
      mode: snapshot.mode,
      points: snapshot.points,
      total: snapshot.total,
    });
    expect(metric.readout).toBe(measureReadout(snapshot, "metric", messages));
    expect(imperial.readout).toBe(
      measureReadout(snapshot, "imperial", messages),
    );
    expect(imperial.readout).not.toBe(metric.readout);
  });
});
