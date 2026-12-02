// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LatLng, UnitSystem } from "@mapcairn/core";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useLatestRef } from "../../hooks/useLatestRef";
import { useMessages } from "../../services";
import { useAnnounce } from "../../ui/LiveRegion";
import {
  createMeasureSession,
  type MeasureMode,
  measureReadout,
} from "./measureSession";

export type { MeasureMode } from "./measureSession";
export { MEASURE_ANNOUNCE_DELAY_MS } from "./measureSession";

/** What {@link useMeasure} returns. */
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
 * The state of one measurement, from a `MeasureSession` that holds it outside
 * React: the points the user has placed, the mode and the total, worked out
 * with the core geodesic maths (WGS 84, not flat pixels).
 *
 * The total is announced through the app-wide announcer only after the points
 * have been still for `MEASURE_ANNOUNCE_DELAY_MS`, so adding points in quick
 * succession or dragging a vertex gives one announcement at the end, not one
 * per change. Nothing is announced before there is a total.
 * @param units - The unit system for the readout and the announcement.
 */
export function useMeasure(units: UnitSystem): UseMeasure {
  const announceRef = useLatestRef(useAnnounce());
  const messages = useMessages();
  const [session] = useState(() =>
    createMeasureSession({ announce: () => announceRef.current, units }),
  );
  const snapshot = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );

  // A change of units is told to the session, which waits again to announce.
  useEffect(() => {
    session.setUnits(units);
  }, [session, units]);
  useEffect(() => session.dispose, [session]);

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
