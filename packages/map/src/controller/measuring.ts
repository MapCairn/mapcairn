// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type LatLng,
  type SurfaceState,
  startMeasure,
  stopMeasure,
} from "@mapcairn/core";
import type { Surfaces } from "./surfaces";
import type { Measurement } from "./types";

/** A measurement lasts while measuring is open, or under a sheet opened over it. */
function keepsMeasurement({ surface, resumeMeasure }: SurfaceState): boolean {
  return surface === "measure" || (surface === "sheet" && resumeMeasure);
}

/** The measure tool of one map: when it is open, and when its points go. */
export function createMeasuring(surfaces: Surfaces, measurement: Measurement) {
  let kept = false;
  const finish = (): void => {
    surfaces.closeExplicitly(stopMeasure());
  };
  const measuring = (): boolean => surfaces.current().surface === "measure";
  const addPoint = (point: LatLng | null): void => {
    if (point !== null && measuring()) {
      measurement.addPoint(point);
    }
  };
  return {
    finish,
    addPoint,
    toggle: (): void => {
      if (measuring()) {
        finish();
      } else {
        surfaces.dispatch(startMeasure());
      }
    },
    /** Call after every change of surface. */
    discardIfLeft: (): void => {
      const keeps = keepsMeasurement(surfaces.current());
      if (kept && !keeps) {
        measurement.clear();
      }
      kept = keeps;
    },
  };
}
