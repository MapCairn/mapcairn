// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapCatalogue,
  creditsLine,
  type LatLng,
  type MessageKey,
  type SearchResult,
} from "@mapcairn/core";
import {
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import {
  Attribution,
  type ChromeSession,
  type ChromeState,
  creditsContent,
  EndStack,
  endStackContent,
  endStackHeightOf,
  MapChrome,
  MapReadout,
  type PinCardHandle,
  readoutFor,
  useFocusTargets,
} from "../chrome";
import type { SheetGroup } from "../controller/surfaces";
import type { MapController, MapControllerState } from "../controller/types";
import { useReadingDirection } from "../hooks/useReadingDirection";
import { useMap } from "../host";
import { landmarkName } from "../host/useLandmarkName";
import {
  type DataLayers,
  IdentifyStatus,
  MapKey,
  useIdentifyFeedback,
} from "../layers";
import { mapKeyContent } from "../layers/mapKeyContent";
import {
  useMessages,
  usePreferences,
  useRoutingProvider,
  useSearchProvider,
  useSettings,
  useSuggestionProvider,
} from "../services";
import {
  DrawToolbar,
  MeasureToolbar,
  SearchPill,
  type UseDirections,
  type UseDraw,
  type UseLocate,
  type UseMeasure,
} from "../tools";
import { drawToolbarContent } from "../tools/DrawToolbar/drawToolbarContent";
import { measureToolbarContent } from "../tools/MeasureToolbar/measureToolbarContent";
import { searchPillContent } from "../tools/SearchPill/searchPillContent";
import { useAnnounce } from "../ui";
import { connectionRetry } from "./connectionRetry";
import { type HostContent, useHostText } from "./hostText";
import { MountedBanners } from "./MountedBanners";
import { MountedSheet } from "./MountedSheet";
import { useMountedTour } from "./MountedTour";
import { asksLayers } from "./mountedShortcuts";
import { routeCredits } from "./routeCredits";
import type { SheetServices } from "./sheetServices";
import { showResult } from "./showResult";
import type { MapTool } from "./tools";
import {
  useReportEngineError,
  useReportLocateError,
  useReportTileError,
} from "./useBannerReports";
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
  /** The session that measures this map's chrome, which `MountedMap` owns. */
  readonly session: ChromeSession;
  /** The state of that session, as `MountedMap` read it. */
  readonly chromeState: ChromeState;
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
  /** What the sheet's Layers and Shapes sections reach the page with. */
  readonly sheetServices: SheetServices;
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

/**
 * Everything floating over one mounted map, laid out by `MapChrome`: the
 * always-present zoom, compass, credits and scale, and what the tools add. The
 * focus targets are made here and handed to the parts that register a control,
 * and focus is moved here: the controller only says which control it goes
 * back to.
 */
export function MountedChrome({
  session,
  chromeState,
  background,
  controller,
  basemaps,
  mainLandmark,
  brand,
  content,
  onNoticeAction,
  tools,
  hasLayers,
  sheetServices,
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
  const text = useHostText(content);
  const { settings } = useSettings();
  const { finePointer, reducedMotion, online } = usePreferences();
  const messages = useMessages();
  const { t } = messages;
  const routing = useRoutingProvider();
  const searchProvider = useSearchProvider();
  const suggestionProvider = useSuggestionProvider();
  const sheetId = useId();
  const creditsId = useId();
  const keyId = useId();
  const readingDirection = useReadingDirection();
  const focus = useFocusTargets(map.focusMap);
  const announce = useAnnounce();
  const pinActions = useRef<PinCardHandle>(null);
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );
  const tourParts = useMountedTour(
    controller,
    focus,
    state.tour,
    content.tour,
    {
      messages,
      announce,
      reducedMotion,
      hidden: chromeState.tourHidden,
    },
    map,
  );
  const { width, height } = chromeState;
  // The key reads its size once, as it starts, and is handed a new object only
  // when the chrome changes size.
  const keyViewport = useMemo(() => ({ width, height }), [width, height]);
  const readout = readoutFor(chromeState.layout, finePointer, cursor);
  const { measuring, drawing, basemapId, basemapFailure, pinFocusRequest } =
    state;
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
  useReportTileError(controller, map.tileError);
  useReportLocateError(controller, locate.state === "error");
  useReportEngineError(
    controller,
    content.engineNotice !== undefined,
    map.error,
  );
  useShowFix(map.adapter, locate.fix);

  const returnFocus = () => {
    const back = controller.takeFocusReturn();
    if (back) {
      focus.restore(back.target);
    }
  };
  // Focus goes back to the opener once an explicitly closed surface is gone.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the surface is the trigger; the controller says whether focus moves.
  useEffect(returnFocus, [state.surface.surface]);
  // A newly dropped pin takes focus on its card's heading. The sheet asks the
  // content for it once the card has drawn, after the title took focus, so it
  // wins over the sheet's title.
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
  const basemap = basemaps.resolve(basemapId);
  // A new object would draw the part again on every commit.
  const endStackWords = useMemo(
    () =>
      endStackContent(
        messages,
        landmarkName(messages, "chrome.endStack.label", map.label),
      ),
    [messages, map.label],
  );
  const creditsWords = useMemo(
    () =>
      creditsContent({
        basemap,
        layerCredits: credits,
        aboutLink: text.creditsLink,
        messages,
        regionName: landmarkName(
          messages,
          "chrome.attribution.label",
          map.label,
        ),
      }),
    [basemap, credits, text.creditsLink, messages, map.label],
  );
  const measureWords = useMemo(
    () =>
      measureToolbarContent(
        messages,
        landmarkName(messages, "tools.measure.region", map.label),
      ),
    [messages, map.label],
  );
  const drawWords = useMemo(
    () =>
      drawToolbarContent(
        messages,
        landmarkName(messages, "tools.draw.region", map.label),
      ),
    [messages, map.label],
  );
  const readoutName = landmarkName(messages, "chrome.readout.label", map.label);
  const searchWords = useMemo(
    () =>
      searchPillContent(
        messages,
        landmarkName(messages, "tools.search.label", map.label),
      ),
    [messages, map.label],
  );
  const keyWords = useMemo(
    () => mapKeyContent(layers.layers, messages),
    [layers.layers, messages],
  );
  const retryEverything = connectionRetry({
    tileError: map.tileError,
    layers: layers.layers,
    retryTiles: map.retry,
    retryLayer: layers.retry,
    done: controller.dismissConnectionNotice,
  });

  return (
    <MapChrome
      session={session}
      state={chromeState}
      background={background}
      modal={state.sheetModal}
      mainLandmark={mainLandmark}
      tour={tourParts.card}
      tourSide={tourParts.side}
      mapKey={
        hasLayers ? (
          <MapKey content={keyWords} idPrefix={keyId} viewport={keyViewport} />
        ) : undefined
      }
      topStart={
        tools.has("search") ? (
          <SearchPill
            content={searchWords}
            messages={messages}
            announce={announce}
            searchProvider={searchProvider}
            suggestionProvider={suggestionProvider}
            focus={focus}
            onSelect={showPick}
            onFocus={controller.searchFocused}
            onBlur={controller.searchBlurred}
          />
        ) : undefined
      }
      endStack={
        <EndStack
          availableHeight={endStackHeightOf(chromeState)}
          focus={focus}
          content={endStackWords}
          zoomButtons={settings.zoomButtons}
          finePointer={finePointer}
          bearing={map.view.bearing}
          onResetBearing={() => map.adapter?.resetBearing()}
          mapOptionsOpen={state.mapOptionsOpen}
          mapOptionsControls={sheetId}
          onMapOptions={hasMapOptions ? controller.toggleMapOptions : undefined}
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
      }
      bottomStart={
        <MapReadout
          messages={messages}
          landmarkName={readoutName}
          adapter={map.adapter}
          view={map.view}
          hostElement={map.hostElement}
          reducedMotion={reducedMotion}
          units={settings.units}
          latlng={readout.latlng}
          showZoom={readout.showZoom}
          onCursorLeave={onCursorLeave}
        />
      }
      bottomEnd={
        <Attribution
          content={creditsWords}
          regionId={creditsId}
          started={map.adapter !== null}
          view={map.view}
          reducedMotion={reducedMotion}
          onUserZoom={map.onUserZoom}
          introHeld={tourParts.holdsCredits}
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
              messages={messages}
              onRetryTiles={map.retry}
              onRetryEverything={retryEverything}
              engineNotice={text.engineNotice}
              onNoticeAction={onNoticeAction}
              focusFallback={map.focusMap}
            />
            {measuring ? (
              <MeasureToolbar
                content={measureWords}
                direction={readingDirection}
                measure={measure}
                onAddPointAtCentre={controller.addPointAtCentre}
                onDone={controller.finishMeasure}
              />
            ) : null}
            {lookingUp ? (
              <IdentifyStatus
                message={t("layers.identify.lookingUp", {})}
                dismissLabel={t("ui.dismiss", {})}
                focusFallback={map.focusMap}
                onCancel={cancelIdentify}
              />
            ) : null}
            {drawing ? (
              <DrawToolbar
                focus={focus}
                content={drawWords}
                messages={messages}
                direction={readingDirection}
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
          <MountedSheet
            session={session}
            chromeState={chromeState}
            direction={readingDirection}
            id={sheetId}
            title={sheetTitle()}
            controller={controller}
            state={state}
            tools={tools}
            hasLayers={hasLayers}
            layers={layers}
            draw={draw}
            directions={directions}
            map={map}
            sheetServices={sheetServices}
            online={online}
            messages={messages}
            announce={announce}
            reducedMotion={reducedMotion}
            units={settings.units}
            text={text}
            imageCredits={creditsLine(basemap, credits)}
            onStartTour={tourParts.start}
            brand={brand}
            pinCardRef={pinActions}
            restoreFocus={() => {
              // A resumed measure toolbar takes focus once its switch has
              // drawn, unless something has taken it first, so the effect
              // above puts it back on Measure once the toolbar has mounted.
              if (!controller.getState().measuring) {
                returnFocus();
              }
            }}
          />
        ) : undefined
      }
    />
  );
}
