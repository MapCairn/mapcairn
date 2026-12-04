// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LatLng, MessageCatalogue, UnitSystem } from "@mapcairn/core";
import { useSessionSnapshot } from "../../hooks/useSessionSnapshot";
import { useMessages } from "../../services";
import {
  type MeasureMode,
  type MeasureSession,
  measureReadout,
} from "./measureSession";

export type { MeasureMode } from "./measureSession";
export { MEASURE_ANNOUNCE_DELAY_MS } from "./measureSession";

/** What {@link useMeasureOf} returns. */
export interface UseMeasure {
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
  /** The total as text in the chosen units, for example "1.25 km". "0 m" or "0 m²" until there are enough points. */
  readonly readout: string;
  /** Adds a vertex at the end. */
  readonly addPoint: (point: LatLng) => void;
  /** Moves the vertex at `index`, for example while it is dragged. Out-of-range indexes are ignored. */
  readonly movePoint: (index: number, point: LatLng) => void;
  /** Removes the last vertex. Does nothing with no points. */
  readonly undo: () => void;
  /** Removes every vertex. */
  readonly clear: () => void;
  /** Switches between distance and area, keeping the points. */
  readonly setMode: (mode: MeasureMode) => void;
}

/**
 * The state of one measurement, read from a `MeasureSession` that the map's
 * mount makes and keeps: the points the user has placed, the mode and the
 * total, worked out with the core geodesic maths (WGS 84, not flat pixels).
 * The session announces the total after the points have been still, and it
 * follows the units itself; this only words the readout.
 * @param session - The measurement to read.
 * @param units - The unit system for the readout.
 */
export function useMeasureOf(
  session: MeasureSession,
  units: UnitSystem,
): UseMeasure {
  const messages = useMessages();
  return readMeasure(session, useSessionSnapshot(session), units, messages);
}

/**
 * What {@link useMeasureOf} returns, for a reader that is not React: the
 * snapshot the session holds now, worded in `units` and `messages`.
 */
export function readMeasure(
  session: MeasureSession,
  snapshot: ReturnType<MeasureSession["getSnapshot"]>,
  units: UnitSystem,
  messages: MessageCatalogue,
): UseMeasure {
  return {
    ...snapshot,
    readout: measureReadout(snapshot, units, messages),
    addPoint: session.addPoint,
    movePoint: session.movePoint,
    undo: session.undo,
    clear: session.clear,
    setMode: session.setMode,
  };
}
