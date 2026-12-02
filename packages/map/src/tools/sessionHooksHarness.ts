// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapAdapter, UnitSystem } from "@mapcairn/core";
import { useEffect, useState } from "react";
import { useLatestRef } from "../hooks/useLatestRef";
import {
  useClipboard,
  useMessages,
  useRoutingProvider,
  useSettings,
  useUrlState,
} from "../services/hooks";
import { useServices } from "../services/ServicesProvider";
import { useAnnounce } from "../ui/LiveRegion";
import { createDirectionsSession } from "./Directions/directionsSession";
import {
  type UseDirections,
  useDirectionsOf,
} from "./Directions/useDirections";
import { createDrawSession } from "./DrawToolbar/drawSession";
import {
  type UseDraw,
  type UseDrawOptions,
  useDrawOf,
} from "./DrawToolbar/useDraw";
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

/** What {@link useDraw} takes: the reader's options and the adapter to draw on. */
export interface HarnessDrawOptions extends UseDrawOptions {
  /** Returns the mounted adapter, or null. */
  readonly getAdapter: () => MapAdapter | null;
}

/**
 * {@link useMeasure} for the shapes, over the tree's ports, catalogue and
 * announcer, with the shapes a link carries read from the tree's address. The
 * latest values are read through refs that update in a layout effect, as a
 * caller of a session may do between renders.
 */
export function useDraw({
  units,
  active,
  getAdapter,
}: HarnessDrawOptions): UseDraw {
  const url = useUrlState();
  const announceRef = useLatestRef(useAnnounce());
  const messagesRef = useLatestRef(useMessages());
  const unitsRef = useLatestRef(units);
  const activeRef = useLatestRef(active);
  const getAdapterRef = useLatestRef(getAdapter);
  const services = useServices();
  const fileSaverRef = useLatestRef(services.fileSaver);
  const clipboardRef = useLatestRef(useClipboard());
  const urlRef = useLatestRef(url);
  const fileOpenerRef = useLatestRef(services.fileOpener);
  const projectionRef = useLatestRef(useSettings().settings.projection);
  const [session] = useState(() =>
    createDrawSession({
      messages: () => messagesRef.current,
      units: () => unitsRef.current,
      announce: () => announceRef.current,
      active: () => activeRef.current,
      getAdapter: () => getAdapterRef.current(),
      projection: () => projectionRef.current,
      fileSaver: () => fileSaverRef.current,
      clipboard: () => clipboardRef.current,
      url: () => urlRef.current,
      fileOpener: () => fileOpenerRef.current,
      linkedShapes: () => url.read().shapes,
    }),
  );
  return useDrawOf(session, { units, active });
}
