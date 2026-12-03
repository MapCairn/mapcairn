// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapAdapter, ReadingDirection } from "@mapcairn/core";
import { useEffect, useRef } from "react";
import type { ChromeGeometry } from "../../chrome/layoutContext";
import { useLatestRef } from "../../hooks/useLatestRef";
import { fitPadding } from "../../layers/reveal";
import {
  createDirectionsBinding,
  type DirectionsBinding,
} from "./directionsMapBinding";
import type { DirectionsOutcome } from "./useDirections";

/** Props for {@link MapDirections}. */
export interface MapDirectionsProps {
  /** The map's engine once it exists, or null while there is none. */
  readonly adapter: MapAdapter | null;
  /** The route or area to draw, or null for none. */
  readonly result: DirectionsOutcome | null;
  /** What the sheet or side panel covers, so the map is fitted clear of it. */
  readonly geometry: ChromeGeometry;
  /** The page's reading direction, which decides which side the panel is on. */
  readonly direction: ReadingDirection;
}

/**
 * Connects directions to the live map: it draws a route or a travel-time area
 * through the map adapter's shape layers and fits the map to it, clear of the
 * sheet or side panel, as `createDirectionsBinding` does. Renders nothing; the
 * engine is given as `adapter`, not read from the map context.
 */
export function MapDirections({
  adapter,
  result,
  geometry,
  direction,
}: MapDirectionsProps) {
  const { layout, viewport, panelEdge } = geometry;
  const geometryRef = useLatestRef({ layout, viewport, panelEdge, direction });
  const resultRef = useLatestRef(result);
  const bindingRef = useRef<DirectionsBinding | null>(null);

  useEffect(() => {
    if (!adapter) {
      return;
    }
    const binding = createDirectionsBinding(adapter, () =>
      fitPadding(geometryRef.current),
    );
    bindingRef.current = binding;
    binding.show(resultRef.current);
    return () => {
      bindingRef.current = null;
      binding.stop();
    };
  }, [adapter, geometryRef, resultRef]);

  useEffect(() => {
    bindingRef.current?.show(result);
  }, [result]);

  return null;
}
