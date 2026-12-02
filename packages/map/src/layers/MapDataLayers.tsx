// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  type FormatterRegistry,
  type LayerFeature,
  type MapAdapter,
  type MapFeatureTap,
} from "@mapcairn/core";
import { useEffect, useRef } from "react";
import { useLatestRef } from "../hooks/useLatestRef";
import { useMap } from "../host";
import { roundPixel } from "../host/overlays/geometry";
import { useMessages } from "../services";
import type { DataLayersSession } from "./dataLayersSession";
import * as styles from "./Layers.css";
import {
  createMapDataLayersBinding,
  type MapDataLayersBinding,
} from "./mapDataLayersBinding";
import { featureOutlines, featurePosition } from "./mapFeatures";
import type { DataLayers } from "./useDataLayers";

const DEFAULT_FORMATTERS = createFormatterRegistry();

/** Props for {@link MapDataLayers}. */
export interface MapDataLayersProps {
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
 * point becomes an open card. Renders nothing; put it inside `MapView`. The
 * work is `createMapDataLayersBinding`'s, which has no React; this only
 * starts it when the adapter appears and stops it when the adapter goes.
 */
export function MapDataLayers({
  session,
  onFeatureTap,
  ignoreTaps = false,
  formatters = DEFAULT_FORMATTERS,
}: MapDataLayersProps) {
  const { adapter } = useMap();
  const messages = useMessages();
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

/** An SVG path along a polygon's rings or a line, in map pixels, or null when it has none. */
function outlinePath(
  adapter: MapAdapter,
  feature: LayerFeature,
): string | null {
  const outlines = featureOutlines(feature);
  if (
    !outlines.every(({ points }) => points.every((p) => adapter.isVisible(p)))
  ) {
    return null;
  }
  const parts = outlines.map(({ points, closed }) => {
    const pixels = points.map((point) => {
      const { x, y } = adapter.project(point);
      return `${roundPixel(x)},${roundPixel(y)}`;
    });
    return `M${pixels.join(" L")}${closed ? " Z" : ""}`;
  });
  return parts.length > 0 ? parts.join(" ") : null;
}

/** Props for {@link SelectionMarker}. */
export interface SelectionMarkerProps {
  /** The layers state, which says which feature is selected. */
  readonly layers: DataLayers;
}

/**
 * A ring around the point whose card is open, so the card and the map agree on which
 * one it is. Render it inside `MapOverlayLayer`; like every overlay it is a
 * picture of state the card already gives in words.
 */
export function SelectionMarker({ layers }: SelectionMarkerProps) {
  const { adapter } = useMap();
  const feature = layers.selected?.feature;
  if (!adapter || !feature) {
    return null;
  }
  if (feature.geometry.type !== "Point") {
    const path = outlinePath(adapter, feature);
    return path ? (
      <g data-testid="selection-marker">
        <path className={styles.selectionHalo} d={path} />
        <path className={styles.selectionRing} d={path} />
      </g>
    ) : null;
  }
  const position = featurePosition(feature);
  if (!position) {
    return null;
  }
  if (!adapter.isVisible(position)) {
    return null;
  }
  const { x, y } = adapter.project(position);
  return (
    <g
      transform={`translate(${roundPixel(x)} ${roundPixel(y)})`}
      data-testid="selection-marker"
    >
      <circle className={styles.selectionHalo} r={16} />
      <circle className={styles.selectionRing} r={16} />
    </g>
  );
}
