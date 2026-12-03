// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapCatalogue,
  creditsLine,
  type LatLng,
} from "@mapcairn/core";
import {
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Attribution,
  type ChromeSession,
  type ChromeState,
  EndStack,
  MapChrome,
  MapReadout,
  type PinCardHandle,
  useFocusTargets,
} from "../chrome";
import type { MapController } from "../controller/types";
import { useReadingDirection } from "../hooks/useReadingDirection";
import { useMap } from "../host";
import { type DataLayers, MapKey, useIdentifyFeedback } from "../layers";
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
  TourCard,
  type UseDirections,
  type UseDraw,
  type UseLocate,
  type UseMeasure,
} from "../tools";
import { StatusMessage, useAnnounce } from "../ui";
import {
  type BottomCentreUse,
  chromeSlots,
  createChromeWords,
  creditsOf,
  sheetTitleOf,
} from "./chromeSlots";
import { type HostContent, useHostText } from "./hostText";
import { MountedSheet } from "./MountedSheet";
import { asksLayers } from "./mountedShortcuts";
import { mountedTour } from "./mountedTour";
import type { SheetServices } from "./sheetServices";
import type { MapTool } from "./tools";
import {
  useReportEngineError,
  useReportLocateError,
  useReportTileError,
} from "./useBannerReports";
import { useShowFix } from "./useShowFix";
import { useZoomAnnouncement } from "./useZoomAnnouncement";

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
  const [wordsMemo] = useState(createChromeWords);
  const tourParts = mountedTour(
    controller,
    focus,
    state.tour,
    content.tour,
    { messages, announce, reducedMotion },
    map,
  );
  const { pinFocusRequest, basemapId } = state;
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

  const credits = creditsOf({
    directions,
    routingCredits: routing?.credits,
    messages,
    layers,
  });
  const basemap = basemaps.resolve(basemapId);
  const slots = chromeSlots({
    controller,
    state,
    basemaps,
    tools,
    hasLayers,
    map,
    text,
    messages,
    announce,
    reducedMotion,
    finePointer,
    zoomButtons: settings.zoomButtons,
    units: settings.units,
    routingCredits: routing?.credits,
    searchProvider,
    suggestionProvider,
    focus,
    layers,
    measure,
    draw,
    directions,
    locate,
    cursor,
    onCursorLeave,
    direction: readingDirection,
    ids: { sheet: sheetId, credits: creditsId, key: keyId },
    lookingUp,
    tour: tourParts,
    onNoticeAction,
    zoomBy,
    viewport: wordsMemo.viewport,
    words: wordsMemo.words({
      messages,
      label: map.label,
      basemap,
      credits,
      creditsLink: text.creditsLink,
      layers: layers.layers,
    }),
  });
  const tourCard = slots.tour?.(chromeState);
  const mapKey = slots.mapKey?.(chromeState);

  return (
    <MapChrome
      session={session}
      state={chromeState}
      background={background}
      modal={state.sheetModal}
      mainLandmark={mainLandmark}
      tour={tourCard ? <TourCard {...tourCard} /> : null}
      tourSide={tourParts.side}
      mapKey={mapKey ? <MapKey {...mapKey} /> : undefined}
      topStart={slots.topStart ? <SearchPill {...slots.topStart} /> : undefined}
      endStack={<EndStack {...slots.endStack(chromeState)} />}
      bottomStart={<MapReadout {...slots.bottomStart(chromeState)} />}
      bottomEnd={<Attribution {...slots.bottomEnd} />}
      bottomCentre={
        slots.bottomCentre ? <BottomCentre uses={slots.bottomCentre} /> : null
      }
      sheet={
        hasSheet ? (
          <MountedSheet
            session={session}
            chromeState={chromeState}
            direction={readingDirection}
            id={sheetId}
            title={sheetTitleOf(
              state.sheetGroup,
              hasMapOptions,
              messages,
              map.label,
            )}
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

/** One thing the bottom centre draws. */
function BottomCentreItem({ use }: { readonly use: BottomCentreUse }) {
  switch (use.kind) {
    case "banner":
      return <StatusMessage {...use.banner.props} />;
    case "measure":
      return <MeasureToolbar {...use.props} />;
    case "identify":
      return <StatusMessage {...use.props} />;
    case "draw":
      return <DrawToolbar {...use.props} />;
  }
}

/** The key a use is drawn under, so a different banner starts afresh. */
function keyOf(use: BottomCentreUse): string {
  return use.kind === "banner" ? use.banner.key : use.kind;
}

/** What the bottom centre draws: a banner, the toolbars in use and the lookup's status. */
function BottomCentre({ uses }: { readonly uses: readonly BottomCentreUse[] }) {
  return (
    <>
      {uses.map((use) => (
        <BottomCentreItem key={keyOf(use)} use={use} />
      ))}
    </>
  );
}
