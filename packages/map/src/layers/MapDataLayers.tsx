// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  type FormatterRegistry,
  hasZoomWindow,
  isQueryLayer,
  type LayerFeature,
  type MapAdapter,
  type MapFeatureTap,
} from "@mapcairn/core";
import { useEffect, useRef } from "react";
import { useLatestRef } from "../hooks/useLatestRef";
import { useMap } from "../host";
import { roundPixel } from "../host/overlays/geometry";
import { useMessages } from "../services";
import * as styles from "./Layers.css";
import { clearDrawn, type DrawnLayers, drawLayers } from "./layerDrawing";
import { featureOutlines, featurePosition } from "./mapFeatures";
import type { DataLayers } from "./useDataLayers";

const DEFAULT_FORMATTERS = createFormatterRegistry();

/** How long the map must stay still, in milliseconds, before layers that depend on its view are told it. */
export const VIEW_SETTLE_MS = 400;

/** Props for {@link MapDataLayers}. */
export interface MapDataLayersProps {
  /** The layers state whose enabled layers are drawn on the map. */
  readonly layers: DataLayers;
  /** Called after a tap on a point has selected it, so the app can open its card. */
  readonly onFeatureTap?: (tap: MapFeatureTap) => void;
  /** True while taps on the map mean something else, such as measuring. */
  readonly ignoreTaps?: boolean;
  /** The formatters label templates may name. Defaults to the built-ins. */
  readonly formatters?: FormatterRegistry;
}

/**
 * Draws the layers that are on, and a shown affected area, through the map
 * adapter, and turns a tap on a point into an open card. Renders nothing; put
 * it inside `MapView`. Every layer is drawn from its definition, so nothing
 * here names one. What changed since the last pass is worked out by
 * `drawLayers`.
 */
export function MapDataLayers({
  layers,
  onFeatureTap,
  ignoreTaps = false,
  formatters = DEFAULT_FORMATTERS,
}: MapDataLayersProps) {
  const { adapter } = useMap();
  const messages = useMessages();
  const drawn = useRef<DrawnLayers>(new Map());
  const { now, layers: states, detail } = layers;

  useEffect(() => {
    if (!adapter) {
      return;
    }
    drawn.current = drawLayers(adapter, states, detail, drawn.current, {
      now: now(),
      formatters,
      catalogue: messages,
    });
  }, [adapter, states, detail, now, formatters, messages]);

  useEffect(
    () => () => {
      if (adapter) {
        clearDrawn(adapter, drawn.current);
      }
      drawn.current = new Map();
    },
    [adapter],
  );

  const latest = useLatestRef({
    choose: layers.choose,
    cancelIdentify: layers.cancelIdentify,
    setView: layers.setView,
    reportTilesSlow: layers.reportTilesSlow,
    reportTilesUnavailable: layers.reportTilesUnavailable,
    reportTilesWrongFormat: layers.reportTilesWrongFormat,
    reportTilesRecovered: layers.reportTilesRecovered,
    onFeatureTap,
    ignoreTaps,
  });
  useEffect(() => {
    if (!adapter) {
      return;
    }
    const stopSlow = adapter.on("tileLayerSlow", ({ layerId, tiles }) => {
      latest.current.reportTilesSlow(layerId, tiles);
    });
    const stopUnavailable = adapter.on(
      "tileLayerUnavailable",
      ({ layerId, tiles }) => {
        latest.current.reportTilesUnavailable(layerId, tiles);
      },
    );
    const stopWrongFormat = adapter.on(
      "tileLayerWrongFormat",
      ({ layerId, tiles }) => {
        latest.current.reportTilesWrongFormat(layerId, tiles);
      },
    );
    const stopRecovered = adapter.on(
      "tileLayerRecovered",
      ({ layerId, tiles }) => {
        latest.current.reportTilesRecovered(layerId, tiles);
      },
    );
    return () => {
      stopSlow();
      stopUnavailable();
      stopWrongFormat();
      stopRecovered();
    };
  }, [adapter, latest]);
  // Once taps mean something else (measuring, say), a raster layer's answer to
  // an earlier tap must not open a card over it.
  useEffect(() => {
    if (ignoreTaps) {
      latest.current.cancelIdentify();
    }
  }, [ignoreTaps, latest]);
  useEffect(() => {
    if (!adapter) {
      return;
    }
    return adapter.on("featureTap", (tap) => {
      const current = latest.current;
      if (current.ignoreTaps) {
        return;
      }
      // One feature opens its card; several open a list to choose from. Either
      // cancels a raster lookup in flight, so its late answer cannot replace it.
      current.choose(tap.hits, { focus: true });
      current.onFeatureTap?.(tap);
    });
  }, [adapter, latest]);

  // Query layers ask for what is in view, and layers with a zoom window say
  // which level to zoom to, so they are told once the map has settled (and
  // straight away when one is turned on), never while it moves.
  const needsView = states.some(
    ({ enabled, definition }) =>
      enabled && (isQueryLayer(definition) || hasZoomWindow(definition)),
  );
  useEffect(() => {
    if (!adapter || !needsView) {
      return;
    }
    const report = () => {
      latest.current.setView(adapter.getBounds(), adapter.getView().zoom);
    };
    report();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = adapter.on("moveEnd", () => {
      clearTimeout(timer);
      timer = setTimeout(report, VIEW_SETTLE_MS);
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [adapter, needsView, latest]);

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
