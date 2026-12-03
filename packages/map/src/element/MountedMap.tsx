// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapCatalogue,
  DRAW_KEY_HELP,
  type LatLng,
  type MapEngineError,
  type MapFeatureTap,
  type ViewState,
} from "@mapcairn/core";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  chromeGeometryOf,
  createChromeSession,
  useChromeState,
} from "../chrome";
import type { MapController } from "../controller/types";
import { useLatestRef } from "../hooks/useLatestRef";
import { useReadingDirection } from "../hooks/useReadingDirection";
import { MapViewInternal } from "../host/MapView";
import {
  type DataLayerState,
  useDataLayersOf,
  useFeatureSelectionOf,
} from "../layers";
import { DEFAULT_FORMATTERS } from "../layers/selectionSession";
import {
  useBasemapAvailability,
  useMessages,
  useSettings,
  useTheme,
} from "../services";
import {
  MapDirections,
  useDirectionsOf,
  useDrawOf,
  useLocateOf,
  useMeasureOf,
} from "../tools";
import { ChromeMap } from "./ChromeParts";
import type { HostContent } from "./hostText";
import type { InterfaceBridge } from "./interfaceBridge";
import { MountedChrome } from "./MountedChrome";
import { asksLayers, mountedShortcuts } from "./mountedShortcuts";
import type { MountSessions } from "./mountSessions";
import type { SheetServices } from "./sheetServices";
import type { MapLayersState } from "./stores";
import { ToolOverlays } from "./ToolOverlays";
import type { MapTool } from "./tools";
import { WebGlUnavailable } from "./WebGlUnavailable";

/** What one mounted map's interface needs from the mount. */
export interface MountedMapProps {
  /** The map's own controller, which holds what the interface does. */
  readonly controller: MapController;
  /** The measurement, the shapes, the stops, the person's location, the layers and the selected set, which the mount holds. */
  readonly sessions: Pick<
    MountSessions,
    "measure" | "draw" | "directions" | "locate" | "layers" | "selection"
  >;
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
  /** What the sheet's Layers and Shapes sections reach the page with. */
  readonly sheetServices: SheetServices;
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
 * measurement, the shapes, the stops, the person's location, the layers and
 * the selected set are the mount's, so the overlays and the chrome read one
 * copy.
 *
 * @remarks What those tools announce starts with the map's label, which the
 * mount puts on `sessions.announce`, so `MapView` does not add it again.
 */
export function MountedMap({
  controller,
  sessions,
  basemaps,
  label,
  regionId,
  mainLandmark,
  brand,
  content,
  onNoticeAction,
  tools,
  hasLayers,
  sheetServices,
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
  const messages = useMessages();
  const {
    basemapId,
    measuring,
    drawing,
    directionsOpen,
    takesTaps,
    pin,
    sheetModal,
  } = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );
  // The chrome's measuring session is made here and read here, so what is
  // drawn beside the chrome can read it too.
  const [chromeSession] = useState(() =>
    createChromeSession({ modal: sheetModal }),
  );
  const chromeState = useChromeState(chromeSession, sheetModal);
  // Which basemaps are down is shared with the picker, which disables them.
  const { unavailable, markUnavailable, clear } = useBasemapAvailability();
  const draw = useDrawOf(sessions.draw, {
    units: settings.units,
    active: drawing,
  });
  const directions = useDirectionsOf(sessions.directions);
  const layers = useDataLayersOf(sessions.layers);
  const selection = useFeatureSelectionOf(sessions.selection, layers);
  const direction = useReadingDirection();
  const measure = useMeasureOf(sessions.measure, settings.units);
  const locate = useLocateOf(sessions.locate);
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
          session={chromeSession}
          chromeState={chromeState}
          background={background}
          controller={controller}
          basemaps={basemaps}
          mainLandmark={mainLandmark}
          brand={brand}
          content={content}
          onNoticeAction={onNoticeAction}
          tools={tools}
          hasLayers={hasLayers}
          sheetServices={sheetServices}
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
      <ChromeMap
        bindings={{
          layers: hasLayers
            ? {
                session: sessions.layers,
                options: {
                  messages,
                  formatters: DEFAULT_FORMATTERS,
                  ignoreTaps: takesTaps,
                  onFeatureTap: (featureTap) => {
                    if (identifies) {
                      controller.featureTapped();
                    }
                    onFeatureTap(featureTap);
                  },
                },
              }
            : null,
          draw,
        }}
      >
        {(map) => (
          <>
            <WebGlUnavailable map={map} />
            <ToolOverlays
              geometry={chromeGeometryOf(chromeState)}
              map={map}
              direction={direction}
              highlights={selection?.entries ?? null}
              selected={layers.selected?.feature ?? null}
              drawn={
                draw.shapes.length > 0
                  ? {
                      shapes: draw.shapes,
                      selection: draw.selection,
                      handles: draw.handles,
                      hoveredHandle: draw.hoveredHandle,
                      hover: drawing ? (cursor ?? undefined) : undefined,
                    }
                  : null
              }
              accuracy={
                tools.has("locate") && locate.fix
                  ? {
                      center: locate.fix.position,
                      accuracyMetres: locate.fix.accuracyMetres,
                    }
                  : null
              }
              measure={
                measuring
                  ? {
                      points: measure.points,
                      mode: measure.mode,
                      hover: cursor ?? undefined,
                    }
                  : null
              }
              directions={{
                stops: directions.stops,
                showCrosshair: directionsOpen,
              }}
              pin={pin}
            />
            <MapDirections
              geometry={chromeGeometryOf(chromeState)}
              adapter={map.adapter}
              result={directions.result}
              direction={direction}
            />
          </>
        )}
      </ChromeMap>
    </MapViewInternal>
  );
}
