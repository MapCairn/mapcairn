// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { type LatLng, startMeasure, stopMeasure } from "@mapcairn/core";
import { createKeptTool } from "./keptTool";
import type { Surfaces } from "./surfaces";
import type { Measurement } from "./types";

/** The measure tool of one map: when it is open, and when its points go. */
export function createMeasuring(surfaces: Surfaces, measurement: Measurement) {
  const tool = createKeptTool(surfaces, {
    surface: "measure",
    start: startMeasure,
    stop: stopMeasure,
    resumes: (state) => state.resumeMeasure,
    discard: measurement.clear,
  });
  return {
    ...tool,
    addPoint: (point: LatLng | null): void => {
      if (point !== null && tool.isOpen()) {
        measurement.addPoint(point);
      }
    },
  };
}
