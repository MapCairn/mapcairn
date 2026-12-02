// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { UnitSystem } from "@mapcairn/core";
import { useEffect, useState } from "react";
import { useLatestRef } from "../hooks/useLatestRef";
import { useRoutingProvider } from "../services/hooks";
import { useAnnounce } from "../ui/LiveRegion";
import { createDirectionsSession } from "./Directions/directionsSession";
import {
  type UseDirections,
  useDirectionsOf,
} from "./Directions/useDirections";
import { createMeasureSession } from "./MeasureToolbar/measureSession";
import { type UseMeasure, useMeasureOf } from "./MeasureToolbar/useMeasure";

/**
 * A measurement session made, kept and read in one call, with the announcer
 * and the units of the component's own tree, for a test of a part that wants
 * only the measurement's state and actions. The map's mount makes the session
 * itself (`createMountSessions`) and hands it on.
 */
export function useMeasure(units: UnitSystem): UseMeasure {
  const announceRef = useLatestRef(useAnnounce());
  const [session] = useState(() =>
    createMeasureSession({ announce: () => announceRef.current, units }),
  );
  useEffect(() => {
    session.setUnits(units);
  }, [session, units]);
  useEffect(() => session.dispose, [session]);
  return useMeasureOf(session, units);
}

/** {@link useMeasure} for a set of directions, over the tree's routing provider. */
export function useDirections(units: UnitSystem): UseDirections {
  const providerRef = useLatestRef(useRoutingProvider());
  const announceRef = useLatestRef(useAnnounce());
  const unitsRef = useLatestRef(units);
  const [session] = useState(() =>
    createDirectionsSession({
      provider: () => providerRef.current,
      announce: () => announceRef.current,
      units: () => unitsRef.current,
    }),
  );
  useEffect(() => session.dispose, [session]);
  return useDirectionsOf(session);
}
