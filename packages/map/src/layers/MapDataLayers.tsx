// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  FormatterRegistry,
  MapAdapter,
  MapFeatureTap,
  MessageCatalogue,
} from "@mapcairn/core";
import { useEffect, useRef } from "react";
import { useLatestRef } from "../hooks/useLatestRef";
import type { DataLayersSession } from "./dataLayersSession";
import {
  createMapDataLayersBinding,
  type MapDataLayersBinding,
} from "./mapDataLayersBinding";
import { DEFAULT_FORMATTERS } from "./selectionSession";

/** Props for {@link MapDataLayers}. */
export interface MapDataLayersProps {
  /** The map's engine once it exists, or null while there is none. */
  readonly adapter: MapAdapter | null;
  /** The words the layers' labels and cards are made with, in the language shown. */
  readonly messages: MessageCatalogue;
  /** The layers session whose enabled layers are drawn on the map. */
  readonly session: DataLayersSession;
  /** Called after a tap on a point has selected it, so the app can open its card. */
  readonly onFeatureTap?: (tap: MapFeatureTap) => void;
  /** True while taps on the map mean something else, such as measuring. */
  readonly ignoreTaps?: boolean;
  /** The formatters label templates may name. Defaults to the built-ins. */
  readonly formatters?: FormatterRegistry;
}

/**
 * Connects the layers session to the map adapter while the map is there: its
 * layers that are on, and a shown affected area, are drawn, and a tap on a
 * point becomes an open card. Renders nothing; the engine and the words are
 * given as properties, not read from context. The work is
 * `createMapDataLayersBinding`'s, which has no React; this only starts it when
 * the adapter appears and stops it when the adapter goes.
 */
export function MapDataLayers({
  adapter,
  messages,
  session,
  onFeatureTap,
  ignoreTaps = false,
  formatters = DEFAULT_FORMATTERS,
}: MapDataLayersProps) {
  const options = { messages, formatters, ignoreTaps, onFeatureTap };
  const latest = useLatestRef(options);
  const bindingRef = useRef<MapDataLayersBinding | null>(null);

  useEffect(() => {
    if (!adapter) {
      return;
    }
    const binding = createMapDataLayersBinding(
      adapter,
      session,
      latest.current,
    );
    bindingRef.current = binding;
    return () => {
      bindingRef.current = null;
      binding.stop();
    };
  }, [adapter, session, latest]);

  useEffect(() => {
    bindingRef.current?.update({
      messages,
      formatters,
      ignoreTaps,
      onFeatureTap,
    });
  }, [messages, formatters, ignoreTaps, onFeatureTap]);

  return null;
}
