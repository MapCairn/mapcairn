// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useEffect, useRef } from "react";
import type { ChromeGeometry } from "../../chrome/layoutContext";
import { useLatestRef } from "../../hooks/useLatestRef";
import { useReadingDirection } from "../../hooks/useReadingDirection";
import { useMap } from "../../host";
import { fitPadding } from "../../layers/reveal";
import {
  createDirectionsBinding,
  type DirectionsBinding,
} from "./directionsMapBinding";
import type { DirectionsOutcome } from "./useDirections";

/** Props for {@link MapDirections}. */
export interface MapDirectionsProps {
  /** The route or area to draw, or null for none. */
  readonly result: DirectionsOutcome | null;
  /** What the sheet or side panel covers, so the map is fitted clear of it. */
  readonly geometry: ChromeGeometry;
}

/**
 * Connects directions to the live map: it draws a route or a travel-time area
 * through the map adapter's shape layers and fits the map to it, clear of the
 * sheet or side panel, as `createDirectionsBinding` does. Renders nothing; put
 * it inside `MapView`.
 */
export function MapDirections({ result, geometry }: MapDirectionsProps) {
  const { adapter } = useMap();
  const { layout, viewport, panelEdge } = geometry;
  const direction = useReadingDirection();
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
