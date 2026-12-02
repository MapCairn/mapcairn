// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  announceMeasureTotal,
  formatArea,
  formatDistance,
  type LatLng,
  type MessageCatalogue,
  measureLineDistance,
  measurePolygonArea,
  type UnitSystem,
} from "@mapcairn/core";
import { createSessionStore } from "../../session/sessionPlumbing";
import type { Announce } from "../../ui/LiveRegion";

/** What is being measured. */
export type MeasureMode = "distance" | "area";

/**
 * How long the points must stay still before the total is announced.
 *
 * @internal
 */
export const MEASURE_ANNOUNCE_DELAY_MS = 800;

/** What a measurement holds: the points, the mode and the total. */
export interface MeasureSnapshot {
  /** Whether the points make an open line (`distance`) or a closed area (`area`). */
  readonly mode: MeasureMode;
  /** The vertices, in the order they were added. */
  readonly points: readonly LatLng[];
  /**
   * The total in metres (`distance`) or square metres (`area`), measured
   * along the geodesic. `null` until there are enough points: two for a
   * distance, three for an area.
   */
  readonly total: number | null;
}

/** What a {@link MeasureSession} reads when it needs it, so a caller can change them. */
export interface MeasureSessionInputs {
  /** Says a total through the app-wide announcer. */
  readonly announce: () => Announce;
  /** The unit system for the announcement to start with. */
  readonly units: UnitSystem;
}

/** One measurement: its state, its actions and the wait before its total is announced. */
export interface MeasureSession {
  /** The current snapshot; the same object until the points or the mode change. */
  readonly getSnapshot: () => MeasureSnapshot;
  /** Calls `listener` after each change to the points or the mode. Returns how to stop. */
  readonly subscribe: (listener: () => void) => () => void;
  /** Adds a vertex at the end. */
  readonly addPoint: (point: LatLng) => void;
  /** Moves the vertex at `index`. An index out of range is ignored. */
  readonly movePoint: (index: number, point: LatLng) => void;
  /** Removes the last vertex. Does nothing with no points. */
  readonly undo: () => void;
  /** Removes every vertex. Does nothing with no points. */
  readonly clear: () => void;
  /** Switches between distance and area, keeping the points. */
  readonly setMode: (mode: MeasureMode) => void;
  /**
   * Sets the unit system the announcement is said in, which starts the wait
   * for it again. The same units change nothing, so a wait already running is
   * kept.
   */
  readonly setUnits: (units: UnitSystem) => void;
  /** Stops a pending announcement; the session stays usable. */
  readonly dispose: () => void;
}

/**
 * The total as text in the chosen units, for example "1.25 km": "0 m" or
 * "0 m²" until there are enough points. Plain, so a caller words it in the
 * catalogue and units it has now.
 */
export function measureReadout(
  { mode, total }: Pick<MeasureSnapshot, "mode" | "total">,
  units: UnitSystem,
  messages: MessageCatalogue,
): string {
  const format = mode === "distance" ? formatDistance : formatArea;
  return format(total ?? 0, units, messages);
}

function totalOf(mode: MeasureMode, points: readonly LatLng[]): number | null {
  // The maths takes [longitude, latitude], the reverse of LatLng.
  const positions = points.map((point) => [point.lng, point.lat]);
  if (mode === "distance") {
    const kilometres = measureLineDistance(positions);
    return kilometres === null ? null : kilometres * 1000;
  }
  return measurePolygonArea(positions);
}

function snapshotOf(
  mode: MeasureMode,
  points: readonly LatLng[],
): MeasureSnapshot {
  return { mode, points, total: totalOf(mode, points) };
}

/**
 * The state of one measurement: the points a person has placed, the mode and
 * the total, worked out with the core geodesic maths (WGS 84, not flat
 * pixels). The total is announced only after the points, the mode and the
 * units have been still for {@link MEASURE_ANNOUNCE_DELAY_MS}, so adding
 * points in quick succession or dragging a vertex gives one announcement at
 * the end, not one per change. Nothing is announced before there is a total.
 * Nothing here reads React or the DOM.
 */
export function createMeasureSession(
  inputs: MeasureSessionInputs,
): MeasureSession {
  const store = createSessionStore(snapshotOf("distance", []));
  let units = inputs.units;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let waiting: {
    readonly mode: MeasureMode;
    readonly total: number | null;
    readonly units: UnitSystem;
  } | null = null;

  function show(mode: MeasureMode, points: readonly LatLng[]): void {
    store.show(snapshotOf(mode, points));
    startWaiting();
  }

  function startWaiting(): void {
    const { mode, total } = store.getSnapshot();
    if (
      waiting?.mode === mode &&
      waiting.total === total &&
      waiting.units === units
    ) {
      return;
    }
    clearTimeout(timer);
    waiting = { mode, total, units };
    if (total === null) {
      return;
    }
    const said = announceMeasureTotal(mode, total, units);
    timer = setTimeout(
      () => inputs.announce()(said),
      MEASURE_ANNOUNCE_DELAY_MS,
    );
  }

  function stopWaiting(): void {
    clearTimeout(timer);
    timer = undefined;
    waiting = null;
  }

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    addPoint(point) {
      const { mode, points } = store.getSnapshot();
      show(mode, [...points, point]);
    },
    movePoint(index, point) {
      const { mode, points } = store.getSnapshot();
      if (index < 0 || index >= points.length) {
        return;
      }
      show(
        mode,
        points.map((existing, at) => (at === index ? point : existing)),
      );
    },
    undo() {
      const { mode, points } = store.getSnapshot();
      if (points.length > 0) {
        show(mode, points.slice(0, -1));
      }
    },
    clear() {
      const { mode, points } = store.getSnapshot();
      if (points.length > 0) {
        show(mode, []);
      }
    },
    setMode(next) {
      const { mode, points } = store.getSnapshot();
      if (next !== mode) {
        show(next, points);
      }
    },
    setUnits(next) {
      units = next;
      startWaiting();
    },
    dispose: stopWaiting,
  };
}
