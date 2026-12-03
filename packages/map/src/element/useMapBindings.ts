// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapAdapter } from "@mapcairn/core";
import { useEffect, useRef } from "react";
import { useLatestRef } from "../hooks/useLatestRef";
import {
  createMapBindings,
  type MapBindings,
  type MapBindingsInputs,
} from "./mapBindings";

/**
 * Keeps the map's bindings (`createMapBindings`) for as long as the engine
 * exists: made when `adapter` appears or the layers session changes, stopped
 * when it goes, and given the new inputs after each render. It draws nothing.
 *
 * @remarks The new inputs, the callbacks for a handle among them, reach the
 *   bindings in a passive effect, after the commit, so an event the engine
 *   raises between the commit and that effect calls the previous callbacks.
 */
export function useMapBindings(
  adapter: MapAdapter | null,
  inputs: MapBindingsInputs,
): void {
  const latest = useLatestRef(inputs);
  const bindingsRef = useRef<MapBindings | null>(null);
  const session = inputs.layers?.session ?? null;

  // biome-ignore lint/correctness/useExhaustiveDependencies: the session is read through `latest`, and a different one starts new bindings
  useEffect(() => {
    if (!adapter) {
      return;
    }
    const bindings = createMapBindings(adapter, latest.current);
    bindingsRef.current = bindings;
    return () => {
      bindingsRef.current = null;
      bindings.stop();
    };
  }, [adapter, session, latest]);

  useEffect(() => {
    bindingsRef.current?.update(inputs);
  });
}
