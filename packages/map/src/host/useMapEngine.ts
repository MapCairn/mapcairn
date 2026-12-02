// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  BasemapDefinition,
  MapAdapter,
  MapClickEvent,
  MapEngineError,
  ViewState,
} from "@mapcairn/core";
import {
  type RefObject,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { useMapAdapterFactory, usePreferences, useSettings } from "../services";
import {
  createMapEngineSession,
  type MapEngineInputs,
  type MapEngineState,
} from "./mapEngineSession";

export type { MapEngineState } from "./mapEngineSession";

/** Options for {@link useMapEngine}. */
export interface UseMapEngineOptions {
  /** The map region; it carries `data-zoom` and receives focus. */
  readonly hostRef: RefObject<HTMLElement | null>;
  /** The element the engine element is appended to. */
  readonly slotRef: RefObject<HTMLElement | null>;
  /** Written with the mounted adapter, or null, for event handlers outside this hook. */
  readonly adapterRef: RefObject<MapAdapter | null>;
  /** Class name of the element the engine mounts into. */
  readonly engineClassName: string;
  readonly initialView: ViewState;
  readonly basemap: BasemapDefinition;
  readonly onViewChange?: (view: ViewState) => void;
  readonly onEngineError?: (
    error: MapEngineError,
    basemap: BasemapDefinition,
  ) => void;
  /** Called when a basemap swap has loaded. */
  readonly onBasemapApplied?: (basemap: BasemapDefinition) => void;
  /** Called when a basemap swap failed; the map keeps `kept`. */
  readonly onBasemapError?: (
    error: MapEngineError,
    failed: BasemapDefinition,
    kept: BasemapDefinition,
  ) => void;
  /**
   * Called when every tile of the basemap the engine is drawing failed to
   * load and none loaded. The engine keeps working.
   */
  readonly onBasemapUnavailable?: (basemap: BasemapDefinition) => void;
  readonly onClick?: (event: MapClickEvent) => void;
  /**
   * Called on every `moveEnd`, before `onViewChange`, and when a press starts
   * on an edit handle. The host cancels a pending long-press with it.
   */
  readonly onMoveEnd: () => void;
  /** Returns true when an engine click should be dropped (after a long-press). */
  readonly shouldDropClick: () => boolean;
  /** Called while the person zooms with a gesture the engine handles. */
  readonly onUserZoom: () => void;
}

/**
 * Reads the map engine's life, which `createMapEngineSession` owns (its
 * documentation has the rules), for a React `MapView`: the hook gives the
 * session what React knows (the adapter factory, the preferences, the
 * settings and the callbacks) and the region and slot once they are drawn.
 */
export function useMapEngine(options: UseMapEngineOptions): MapEngineState {
  const createAdapter = useMapAdapterFactory();
  const { reducedMotion } = usePreferences();
  const { projection } = useSettings().settings;
  const { hostRef, slotRef, adapterRef } = options;
  const inputs: MapEngineInputs = {
    createAdapter,
    reducedMotion,
    projection,
    basemap: options.basemap,
    onViewChange: options.onViewChange,
    onEngineError: options.onEngineError,
    onBasemapApplied: options.onBasemapApplied,
    onBasemapError: options.onBasemapError,
    onBasemapUnavailable: options.onBasemapUnavailable,
    onClick: options.onClick,
    onMoveEnd: options.onMoveEnd,
    shouldDropClick: options.shouldDropClick,
    onUserZoom: options.onUserZoom,
  };
  const [session] = useState(() =>
    createMapEngineSession(
      {
        initialView: options.initialView,
        engineClassName: options.engineClassName,
        adapterChanged: (adapter) => {
          adapterRef.current = adapter;
        },
      },
      inputs,
    ),
  );
  // Every commit, so a callback is the latest one when the engine calls it.
  useLayoutEffect(() => {
    session.update(inputs);
  });
  // A new factory mounts the engine again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `createAdapter` is the trigger; the session reads it through `update`.
  useEffect(() => {
    const host = hostRef.current;
    const slot = slotRef.current;
    if (!host || !slot) {
      return;
    }
    session.attach(host, slot);
    return session.detach;
  }, [session, hostRef, slotRef, createAdapter]);
  return useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
}
