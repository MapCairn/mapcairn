// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapCatalogue,
  creditsLine,
  type LatLng,
  type MessageKey,
  type SearchResult,
  type UnitSystem,
} from "@mapcairn/core";
import {
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import {
  Attribution,
  EndStack,
  FocusRegistryProvider,
  MapChrome,
  MapReadout,
  Sheet,
  useChromeLayout,
  useFocusReturn,
} from "../chrome";
import { StatusShownContext } from "../chrome/EndStack/statusShown";
import type { SheetGroup } from "../controller/surfaces";
import type { MapController, MapControllerState } from "../controller/types";
import { useMap } from "../host";
import {
  type DataLayers,
  IdentifyStatus,
  MapKey,
  useIdentifyFeedback,
} from "../layers";
import { ShapesSection, SheetContent } from "../panels";
import { content as sheetContent } from "../panels/SheetContent/SheetContent.css";
import { useMessages, useRoutingProvider, useSettings } from "../services";
import {
  DirectionsPanel,
  DrawToolbar,
  MeasureToolbar,
  SearchPill,
  type UseDirections,
  type UseDraw,
  type UseLocate,
  type UseMeasure,
} from "../tools";
import { useAnnounce } from "../ui";
import { useBrandRow } from "./BrandSlot";
import { type HostContent, useHostText } from "./hostText";
import {
  MountedBanners,
  useReportEngineError,
  useReportLocateError,
  useReportTileError,
} from "./MountedBanners";
import { MountedPinCard, type PinCardHandle } from "./MountedPinCard";
import { useMountedTour } from "./MountedTour";
import { asksLayers, mountedShortcuts } from "./mountedShortcuts";
import { routeCredits } from "./routeCredits";
import { showResult } from "./showResult";
import type { MapTool } from "./tools";
import { useShowFix } from "./useShowFix";
import { useZoomAnnouncement } from "./useZoomAnnouncement";

/** The sheet's title, by what it holds. */
const SHEET_TITLES = {
  "map-options": "app.sheetTitle.mapOptions",
  settings: "app.sheetTitle.settings",
  directions: "app.sheetTitle.directions",
} as const satisfies Readonly<Record<SheetGroup, MessageKey>>;

/**
 * The title of the sheet. Without the Map options tool the Map options group
 * is the draw tool's Shapes section alone, which takes the name of the button
 * that opens it, so the title and the section's heading are not one name twice.
 */
function sheetTitleKey(group: SheetGroup, hasMapOptions: boolean) {
  return group === "map-options" && !hasMapOptions
    ? ("tools.draw.shapesAndExport" as const)
    : SHEET_TITLES[group];
}

/** Whether anything is to be shown in the bottom centre: a banner, a toolbar or the lookup's status. */
function showsBottomCentre(
  { banner, measuring, drawing }: MapControllerState,
  lookingUp: boolean,
): boolean {
  return banner !== null || measuring || drawing || lookingUp;
}

/** What the chrome of one mounted map reads and changes. */
export interface MountedChromeProps {
  /** The map region, from `MapView`'s `chrome` render prop. */
  readonly background: ReactNode;
  readonly controller: MapController;
  readonly basemaps: BasemapCatalogue;
  /** Whether the map is wrapped in the page's `main` landmark. */
  readonly mainLandmark: boolean;
  /** The element's container for the sheet's brand, which the host fills. */
  readonly brand: HTMLElement | undefined;
  /** The words and links the page gave. */
  readonly content: HostContent;
  /** Says a notice's button was pressed, for the page to act on. */
  readonly onNoticeAction: () => void;
  readonly tools: ReadonlySet<MapTool>;
  /** Whether the page gave layers, for the sheet's layers section. */
  readonly hasLayers: boolean;
  readonly layers: DataLayers;
  readonly measure: UseMeasure;
  readonly draw: UseDraw;
  readonly directions: UseDirections;
  readonly locate: UseLocate;
  /** Where the pointer is over the map, or null when it is not. */
  readonly cursor: LatLng | null;
  /** Says the pointer has left the map and the readout. */
  readonly onCursorLeave: () => void;
}

/** Props for {@link ChromeReadout}. */
interface ChromeReadoutProps {
  readonly units: UnitSystem;
  readonly cursor: LatLng | null;
  readonly onCursorLeave: () => void;
}

/**
 * The bottom-start readout. The cursor coordinates need a fine pointer. The
 * zoom level also needs the side panel layout, so a narrow window keeps the
 * coordinates but not the zoom, and a phone has neither: the readout stays as
 * short as the scale bar on a touch screen.
 */
function ChromeReadout({ units, cursor, onCursorLeave }: ChromeReadoutProps) {
  const { finePointer, layout } = useChromeLayout();
  return (
    <MapReadout
      units={units}
      latlng={finePointer ? cursor : null}
      showZoom={finePointer && layout === "panel"}
      onCursorLeave={onCursorLeave}
    />
  );
}

/**
 * Everything floating over one mounted map, laid out by `MapChrome`: the
 * always-present zoom, compass, credits and scale, and what the tools add. The
 * focus registry sits here, and focus is moved here: the controller only says
 * which control it goes back to.
 */
export function MountedChrome(props: MountedChromeProps) {
  const map = useMap();
  return (
    <FocusRegistryProvider focusMap={map.focusMap}>
      <ChromeSlots {...props} />
    </FocusRegistryProvider>
  );
}

function ChromeSlots({
  background,
  controller,
  basemaps,
  mainLandmark,
  brand,
  content,
  onNoticeAction,
  tools,
  hasLayers,
  layers,
  measure,
  draw,
  directions,
  locate,
  cursor,
  onCursorLeave,
}: MountedChromeProps) {
  const map = useMap();
  const requestZoomAnnouncement = useZoomAnnouncement(map);
  const zoomBy = (direction: "in" | "out") => {
    requestZoomAnnouncement();
    if (direction === "in") {
      map.adapter?.zoomIn();
    } else {
      map.adapter?.zoomOut();
    }
  };
  const brandRow = useBrandRow(brand);
  const text = useHostText(content);
  const { settings } = useSettings();
  const messages = useMessages();
  const { t } = messages;
  const routing = useRoutingProvider();
  const sheetId = useId();
  const restoreFocus = useFocusReturn();
  const announce = useAnnounce();
  const pinActions = useRef<PinCardHandle>(null);
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );
  const tourParts = useMountedTour(controller, state.tour, content.tour);
  const {
    measuring,
    drawing,
    basemapId,
    chosenBasemapId,
    basemapFailure,
    pinFocusRequest,
  } = state;
  const hasMapOptions = tools.has("map-options");
  const hasSheet =
    hasMapOptions ||
    tools.has("settings") ||
    tools.has("directions") ||
    tools.has("draw");
  const { addPoint, clear } = measure;
  const { onMapClick, discardDraft } = draw;
  const { addStop } = directions;
  const { adapter } = map;
  const { identifyAt, choose, cancelIdentify } = layers;
  const identifies = asksLayers(tools, hasLayers);

  // Here, inside the map, what is announced names the map by its label.
  useLayoutEffect(
    () =>
      controller.connect({
        announce,
        measurement: { addPoint, clear },
        drawing: { onMapClick, discardDraft },
        directions: { addStop },
        identification: {
          drawnAt: (point) =>
            identifies ? (adapter?.featuresAt(point).length ?? 0) : 0,
          openDrawnAtCentre: () => {
            if (!identifies || !adapter) {
              return 0;
            }
            const hits = adapter.featuresAt(
              adapter.project(adapter.getView().center),
            );
            if (hits.length > 0) {
              choose(hits, { focus: true });
            }
            return hits.length;
          },
          lookUp: async (place) => {
            if (!identifies || !adapter) {
              return null;
            }
            return identifyAt(
              { latlng: place, zoom: adapter.getView().zoom },
              { focus: true },
            );
          },
          cancel: cancelIdentify,
        },
      }),
    [
      controller,
      announce,
      addPoint,
      clear,
      onMapClick,
      discardDraft,
      addStop,
      adapter,
      identifies,
      identifyAt,
      choose,
      cancelIdentify,
    ],
  );
  const lookingUp = useIdentifyFeedback(layers.identifying);
  useReportTileError(controller);
  useReportLocateError(controller, locate.state === "error");
  useReportEngineError(controller, content.engineNotice !== undefined);
  useShowFix(tools.has("locate") ? locate.fix : null);

  const returnFocus = () => {
    const back = controller.takeFocusReturn();
    if (back) {
      restoreFocus(back.target);
    }
  };
  // Focus goes back to the opener once an explicitly closed surface is gone.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the surface is the trigger; the controller says whether focus moves.
  useEffect(returnFocus, [state.surface.surface]);
  // A newly dropped pin takes focus on its card's heading. This parent effect
  // runs after the sheet's own, so it wins over the sheet's title.
  useEffect(() => {
    if (pinFocusRequest > 0) {
      pinActions.current?.focusCard();
    }
  }, [pinFocusRequest]);

  const showPick = (result: SearchResult) => {
    if (map.adapter) {
      showResult(map.adapter, result);
    }
  };
  const sheetTitle = () => {
    const title = t(sheetTitleKey(state.sheetGroup, hasMapOptions), {});
    return map.label ? `${title} (${map.label})` : title;
  };
  const credits = directions.result
    ? routeCredits(routing?.credits, messages, layers.credits)
    : layers.credits;
  const sheetBody = (shown: MapControllerState) => {
    if (shown.directionsOpen) {
      return (
        <DirectionsPanel
          directions={directions}
          pin={shown.pin}
          note={text.routingNote}
        />
      );
    }
    if (shown.sheetGroup === "map-options" && !hasMapOptions) {
      return (
        <div className={sheetContent} data-testid="sheet-content">
          <ShapesSection draw={draw} />
        </div>
      );
    }
    return (
      <SheetContent
        section={shown.sheetSection}
        basemapId={chosenBasemapId}
        onBasemapChange={controller.chooseBasemap}
        onShowOnMap={controller.revealMap}
        imageCredits={creditsLine(basemaps.resolve(basemapId), credits)}
        hasPin={shown.pin !== null}
        onDropPin={controller.dropPinAtCentre}
        pinCard={
          shown.pin ? (
            <MountedPinCard
              ref={pinActions}
              position={shown.pin}
              onClear={controller.clearPin}
              lookupNote={text.pinLookupNote}
            />
          ) : undefined
        }
        layers={hasLayers ? layers : undefined}
        draw={tools.has("draw") ? draw : undefined}
        intro=""
        privacyHref={text.privacyHref}
        privacyNote={text.privacyNote}
        about={text.about}
        onStartTour={tourParts.start}
        hasSearch={tools.has("search")}
        shortcuts={mountedShortcuts(tools, hasLayers)}
      />
    );
  };

  return (
    <MapChrome
      background={background}
      modal={state.sheetModal}
      mainLandmark={mainLandmark}
      tour={tourParts.card}
      tourSide={tourParts.side}
      mapKey={hasLayers ? <MapKey layers={layers} /> : undefined}
      topStart={
        tools.has("search") ? (
          <SearchPill
            onSelect={showPick}
            onFocus={controller.searchFocused}
            onBlur={controller.searchBlurred}
          />
        ) : undefined
      }
      endStack={
        <StatusShownContext.Provider value={state.banner !== null}>
          <EndStack
            bearing={map.view.bearing}
            onResetBearing={() => map.adapter?.resetBearing()}
            mapOptionsOpen={state.mapOptionsOpen}
            mapOptionsControls={sheetId}
            onMapOptions={
              hasMapOptions ? controller.toggleMapOptions : undefined
            }
            settingsOpen={state.settingsOpen}
            settingsControls={sheetId}
            onSettings={
              tools.has("settings") ? controller.toggleSettings : undefined
            }
            measuring={measuring}
            onMeasure={
              tools.has("measure") ? controller.toggleMeasure : undefined
            }
            directions={
              tools.has("directions")
                ? {
                    active: state.directionsOpen,
                    controls: sheetId,
                    onToggle: controller.toggleDirections,
                  }
                : undefined
            }
            drawing={drawing}
            onDraw={tools.has("draw") ? controller.toggleDraw : undefined}
            locating={locate.state === "locating"}
            onLocate={tools.has("locate") ? locate.locate : undefined}
            canZoomIn={map.canZoomIn}
            canZoomOut={map.canZoomOut}
            onZoomIn={() => zoomBy("in")}
            onZoomOut={() => zoomBy("out")}
          />
        </StatusShownContext.Provider>
      }
      bottomStart={
        <ChromeReadout
          units={settings.units}
          cursor={cursor}
          onCursorLeave={onCursorLeave}
        />
      }
      bottomEnd={
        <Attribution
          basemap={basemaps.resolve(basemapId)}
          layerCredits={credits}
          introHeld={tourParts.holdsCredits}
          aboutLink={text.creditsLink}
        />
      }
      bottomCentre={
        showsBottomCentre(state, lookingUp) ? (
          <>
            <MountedBanners
              controller={controller}
              banners={state.banners}
              banner={state.banner}
              basemapFailure={basemapFailure}
              locate={locate}
              layers={layers}
              engineNotice={text.engineNotice}
              onNoticeAction={onNoticeAction}
            />
            {measuring ? (
              <MeasureToolbar
                measure={measure}
                onAddPointAtCentre={controller.addPointAtCentre}
                onDone={controller.finishMeasure}
              />
            ) : null}
            {lookingUp ? <IdentifyStatus onCancel={cancelIdentify} /> : null}
            {drawing ? (
              <DrawToolbar
                draw={draw}
                onDone={controller.finishDraw}
                onOpenShapes={controller.openShapes}
              />
            ) : null}
          </>
        ) : null
      }
      sheet={
        hasSheet ? (
          <Sheet
            id={sheetId}
            testId="map-options-sheet"
            open={state.sheetOpen}
            title={sheetTitle()}
            detent={state.sheetDetent}
            onDetentChange={controller.setDetent}
            onModalChange={controller.setSheetModal}
            onClose={controller.closeSheet}
            brand={brandRow}
            restoreFocus={() => {
              // A resumed measure toolbar takes focus as it mounts, so the
              // effect above puts it back on Measure once that has happened.
              if (!controller.getState().measuring) {
                returnFocus();
              }
            }}
          >
            {state.sheetOpen ? sheetBody(state) : null}
          </Sheet>
        ) : undefined
      }
    />
  );
}
