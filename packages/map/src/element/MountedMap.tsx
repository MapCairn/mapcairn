// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapCatalogue,
  DRAW_KEY_HELP,
  type LatLng,
  type MapAdapter,
  type MapEngineError,
  type MapFeatureTap,
  type ViewState,
} from "@mapcairn/core";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { MapController } from "../controller/types";
import { useLatestRef } from "../hooks/useLatestRef";
import {
  AccuracyCircle,
  CentreCrosshair,
  DrawOverlay,
  MapOverlayLayer,
  MeasureOverlay,
  PinMarker,
} from "../host";
import { MapViewInternal } from "../host/MapView";
import { useAnnouncementFormat } from "../host/useAnnouncementFormat";
import {
  type DataLayerState,
  MapDataLayers,
  SelectionHighlights,
  SelectionMarker,
  SelectionProvider,
  useDataLayersOf,
  useDataLayersSession,
  useFeatureSelection,
} from "../layers";
import { useBasemapAvailability, useSettings, useTheme } from "../services";
import {
  DirectionsOverlay,
  DrawMapBindings,
  MapDirections,
  useDirections,
  useLocate,
  useMeasure,
} from "../tools";
import { useDrawOver } from "../tools/DrawToolbar/useDraw";
import { LiveRegionScope } from "../ui";
import type { HostContent } from "./hostText";
import type { InterfaceBridge } from "./interfaceBridge";
import { MountedChrome } from "./MountedChrome";
import { asksLayers, mountedShortcuts } from "./mountedShortcuts";
import type { MapLayersState } from "./stores";
import type { MapTool } from "./tools";
import { WebGlUnavailable } from "./WebGlUnavailable";

/** What one mounted map's interface needs from the mount. */
export interface MountedMapProps {
  /** The map's own controller, which holds what the interface does. */
  readonly controller: MapController;
  readonly basemaps: BasemapCatalogue;
  readonly label: string | undefined;
  /** The id of the map region, if the page gave one. */
  readonly regionId: string | undefined;
  /** Whether the map is wrapped in the page's `main` landmark. */
  readonly mainLandmark: boolean;
  /** The element's container for the sheet's brand, if it lends one. */
  readonly brand: HTMLElement | undefined;
  /** The words and links the page gave. */
  readonly content: HostContent;
  readonly onNoticeAction: () => void;
  /** The tools to compose. Zoom, the compass, the credits and the scale are always there. */
  readonly tools: ReadonlySet<MapTool>;
  /** Whether the page gave layers. The sheet lists them when it is a tool. */
  readonly hasLayers: boolean;
  /** The adapter that is drawing, or null, for what drawing reads at the map's centre. */
  readonly getAdapter: () => MapAdapter | null;
  readonly onViewChange: (view: ViewState) => void;
  readonly onClick: (position: LatLng) => void;
  readonly onFeatureTap: (tap: MapFeatureTap) => void;
  readonly onEngineError: (error: MapEngineError) => void;
  /** Where the interface reports its layers and lends the handle's actions. */
  readonly bridge: InterfaceBridge;
}

/** The layers' state as the handle's store holds it. */
function layersStateOf(
  catalogue: MapLayersState["catalogue"],
  layers: readonly DataLayerState[],
): MapLayersState {
  return {
    catalogue,
    layers: layers.map(({ definition, enabled, status }) => ({
      id: definition.id,
      enabled,
      status: status.kind,
    })),
  };
}

/**
 * One map's interface: the engine host with zoom, the compass, the credits and
 * the scale, and the tools the page named. A tool that is not named gets no
 * handler, so its button, box or overlay is not drawn. What the surfaces, the
 * pin, the basemap and a click on the map do is the controller's. The
 * measurement, the shapes, the stops, the layers and the person's location
 * live here, so the overlays and the chrome read one copy.
 *
 * @remarks What those tools announce starts with the map's label, so the label
 * is put on announcements here, above their hooks, and not again by `MapView`.
 */
export function MountedMap(props: MountedMapProps) {
  const format = useAnnouncementFormat(props.label);
  return (
    <LiveRegionScope format={format}>
      <MountedMapBody {...props} />
    </LiveRegionScope>
  );
}

function MountedMapBody({
  controller,
  basemaps,
  label,
  regionId,
  mainLandmark,
  brand,
  content,
  onNoticeAction,
  tools,
  hasLayers,
  getAdapter,
  onViewChange,
  onClick,
  onFeatureTap,
  onEngineError,
  bridge,
}: MountedMapProps) {
  // Applies the theme shown. The controller picks the basemap that goes with it.
  useTheme();
  // Where the pointer is over the map, for the readout and the lines the
  // measure and draw tools stretch to it.
  const [cursor, setCursor] = useState<LatLng | null>(null);
  const { settings } = useSettings();
  const { basemapId, measuring, drawing, directionsOpen, takesTaps, pin } =
    useSyncExternalStore(
      controller.subscribe,
      controller.getState,
      controller.getState,
    );
  // Which basemaps are down is shared with the picker, which disables them.
  const { unavailable, markUnavailable, clear } = useBasemapAvailability();
  const draw = useDrawOver(
    { units: settings.units, active: drawing, getAdapter },
    () => (tools.has("draw") ? controller.linkedShapes : undefined),
  );
  const directions = useDirections(settings.units);
  const layersSession = useDataLayersSession({
    initial: controller.linkedLayers,
  });
  const layers = useDataLayersOf(layersSession);
  const selection = useFeatureSelection(layers);
  const measure = useMeasure(settings.units);
  const locate = useLocate(settings.units, { announceErrors: false });
  useEffect(() => {
    controller.layersChanged(layers.urlValue);
  }, [controller, layers.urlValue]);
  // What the handle reads and calls, reached through the latest values so the
  // actions are lent once.
  const latest = useLatestRef(layers);
  const { setMode, clear: clearMeasure, addPoint } = measure;
  const canMeasure = tools.has("measure");
  useEffect(
    () =>
      bridge.connect({
        setLayerEnabled: (id, enabled) =>
          latest.current.setEnabled(id, enabled),
        showMeasurement: (mode, points) => {
          if (!canMeasure) {
            return;
          }
          controller.openMeasure();
          setMode(mode);
          clearMeasure();
          for (const point of points) {
            addPoint({ lat: point.lat, lng: point.lng });
          }
        },
      }),
    [bridge, latest, canMeasure, controller, setMode, clearMeasure, addPoint],
  );
  const layersState = useMemo(
    () => layersStateOf(layers.catalogue.status, layers.layers),
    [layers.catalogue.status, layers.layers],
  );
  useEffect(() => {
    bridge.publishLayers(layersState);
  }, [bridge, layersState]);
  // The pin is cleared in Map options, so it can be dropped only with it.
  const hasPinTool = tools.has("map-options");
  const identifies = asksLayers(tools, hasLayers);
  return (
    <SelectionProvider selection={selection}>
      <MapViewInternal
        id={regionId}
        mainLandmark={mainLandmark}
        testId="map-host"
        label={label}
        announceLabel={false}
        initialView={controller.initialView}
        basemap={basemaps.resolve(basemapId)}
        cursor={takesTaps ? "crosshair" : "grab"}
        onViewChange={onViewChange}
        onBasemapApplied={(basemap) => {
          // A basemap that draws again is trusted again.
          clear(basemap.id);
          controller.basemapApplied(basemap);
        }}
        onBasemapError={controller.basemapFailed}
        onBasemapUnavailable={(basemap) => {
          // `unavailable` is from the last render, so it can miss a mark made
          // a moment ago. That only lets the map go back to a basemap that is
          // down too, which reports itself and is then left, and the reported
          // basemap itself is always left.
          if (controller.basemapUnavailable(basemap, unavailable)) {
            markUnavailable(basemap.id);
          }
        }}
        onClick={(event) => {
          controller.mapClick(event);
          onClick(event.latlng);
        }}
        // The draw keys come before the map's own, and only while drawing.
        onKeyCommand={draw.keyCommand}
        keyHelp={drawing ? DRAW_KEY_HELP : undefined}
        onPointerMove={setCursor}
        onLongPress={
          hasPinTool ? (event) => controller.longPress(event.latlng) : undefined
        }
        onDropPinKey={hasPinTool ? controller.dropPinAtCentre : undefined}
        onIdentifyKey={identifies ? controller.identifyAtCentre : undefined}
        onEngineError={(error, failed) => {
          controller.engineFailed(error, failed);
          onEngineError(error);
        }}
        shortcuts={mountedShortcuts(tools, hasLayers)}
        onEscape={controller.escape}
        chrome={(background) => (
          <MountedChrome
            background={background}
            controller={controller}
            basemaps={basemaps}
            mainLandmark={mainLandmark}
            brand={brand}
            content={content}
            onNoticeAction={onNoticeAction}
            tools={tools}
            hasLayers={hasLayers}
            layers={layers}
            measure={measure}
            draw={draw}
            directions={directions}
            locate={locate}
            cursor={cursor}
            onCursorLeave={() => setCursor(null)}
          />
        )}
      >
        {hasLayers ? (
          <MapDataLayers
            session={layersSession}
            ignoreTaps={takesTaps}
            onFeatureTap={(featureTap) => {
              if (identifies) {
                controller.featureTapped();
              }
              onFeatureTap(featureTap);
            }}
          />
        ) : null}
        <MapOverlayLayer>
          <SelectionMarker layers={layers} />
          <SelectionHighlights />
          {draw.shapes.length > 0 ? (
            <DrawOverlay
              shapes={draw.shapes}
              selection={draw.selection}
              handles={draw.handles}
              hoveredHandle={draw.hoveredHandle}
              hover={drawing ? (cursor ?? undefined) : undefined}
              testId="draw-overlay"
            />
          ) : null}
          {tools.has("locate") && locate.fix ? (
            <AccuracyCircle
              center={locate.fix.position}
              accuracyMetres={locate.fix.accuracyMetres}
              testId="accuracy-circle"
            />
          ) : null}
          {measuring ? (
            <>
              <MeasureOverlay
                points={measure.points}
                mode={measure.mode}
                hover={cursor ?? undefined}
                testId="measure-overlay"
              />
              <CentreCrosshair testId="centre-crosshair" />
            </>
          ) : null}
          <DirectionsOverlay
            stops={directions.stops}
            showCrosshair={directionsOpen}
            testId="directions-overlay"
          />
          {pin ? <PinMarker position={pin} testId="pin-marker" /> : null}
        </MapOverlayLayer>
        <MapDirections result={directions.result} />
        <DrawMapBindings draw={draw} />
        <WebGlUnavailable />
      </MapViewInternal>
    </SelectionProvider>
  );
}
