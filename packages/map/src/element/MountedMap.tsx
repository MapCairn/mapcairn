// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  BasemapCatalogue,
  LatLng,
  MapEngineError,
  MapFeatureTap,
  ViewState,
} from "@mapcairn/core";
import { useEffect, useSyncExternalStore } from "react";
import type { MapController } from "../controller/types";
import {
  AccuracyCircle,
  MapOverlayLayer,
  MapView,
  MeasureOverlay,
  PinMarker,
} from "../host";
import { MapDataLayers, useDataLayers } from "../layers";
import { useSettings, useTheme } from "../services";
import { useLocate, useMeasure } from "../tools";
import { MountedChrome } from "./MountedChrome";
import { mountedShortcuts } from "./mountedShortcuts";
import type { MapTool } from "./tools";

/** What one mounted map's interface needs from the mount. */
export interface MountedMapProps {
  /** The map's own controller, which holds what the interface does. */
  readonly controller: MapController;
  readonly basemaps: BasemapCatalogue;
  readonly label: string | undefined;
  /** The tools to compose. Zoom, the compass, the credits and the scale are always there. */
  readonly tools: ReadonlySet<MapTool>;
  /** Whether the page gave layers. The sheet lists them when it is a tool. */
  readonly hasLayers: boolean;
  readonly onViewChange: (view: ViewState) => void;
  readonly onClick: (position: LatLng) => void;
  readonly onFeatureTap: (tap: MapFeatureTap) => void;
  readonly onEngineError: (error: MapEngineError) => void;
}

/**
 * One map's interface: the engine host with zoom, the compass, the credits and
 * the scale, and the tools the page named. A tool that is not named gets no
 * handler, so its button, box or overlay is not drawn. What the surfaces, the
 * pin and the basemap do is the controller's. The measurement, the layers and
 * the person's location live here, so the overlays and the chrome read one
 * copy.
 */
export function MountedMap({
  controller,
  basemaps,
  label,
  tools,
  hasLayers,
  onViewChange,
  onClick,
  onFeatureTap,
  onEngineError,
}: MountedMapProps) {
  // Applies the theme shown. The controller picks the basemap that goes with it.
  useTheme();
  const { settings } = useSettings();
  const { basemapId, measuring, pin } = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );
  const layers = useDataLayers({ initial: controller.linkedLayers });
  const measure = useMeasure(settings.units);
  const locate = useLocate(settings.units, { announceErrors: false });
  useEffect(() => {
    controller.layersChanged(layers.urlValue);
  }, [controller, layers.urlValue]);
  // The pin is cleared in Map options, so it can be dropped only with it.
  const hasPinTool = tools.has("map-options");
  return (
    <MapView
      label={label}
      initialView={controller.initialView}
      basemap={basemaps.resolve(basemapId)}
      cursor={measuring ? "crosshair" : "grab"}
      onViewChange={onViewChange}
      onBasemapApplied={controller.basemapApplied}
      onClick={(event) => {
        controller.mapClick(event.latlng);
        onClick(event.latlng);
      }}
      onLongPress={
        hasPinTool ? (event) => controller.dropPin(event.latlng) : undefined
      }
      onDropPinKey={hasPinTool ? controller.dropPinAtCentre : undefined}
      onEngineError={onEngineError}
      shortcuts={mountedShortcuts(tools)}
      onEscape={controller.escape}
      chrome={(background) => (
        <MountedChrome
          background={background}
          controller={controller}
          basemaps={basemaps}
          tools={tools}
          hasLayers={hasLayers}
          layers={layers}
          measure={measure}
          locate={locate}
        />
      )}
    >
      {hasLayers ? (
        <MapDataLayers
          layers={layers}
          ignoreTaps={measuring}
          onFeatureTap={onFeatureTap}
        />
      ) : null}
      <MapOverlayLayer>
        {tools.has("locate") && locate.fix ? (
          <AccuracyCircle
            center={locate.fix.position}
            accuracyMetres={locate.fix.accuracyMetres}
          />
        ) : null}
        {measuring ? (
          <MeasureOverlay points={measure.points} mode={measure.mode} />
        ) : null}
        {pin ? <PinMarker position={pin} testId="pin-marker" /> : null}
      </MapOverlayLayer>
    </MapView>
  );
}
