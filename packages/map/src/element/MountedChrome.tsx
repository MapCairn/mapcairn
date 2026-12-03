// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapCatalogue,
  creditsLine,
  type LatLng,
} from "@mapcairn/core";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  type ChromeSession,
  type ChromeState,
  chromePart,
  useFocusTargets,
} from "../chrome";
import type { MapChromeElement } from "../chrome/MapChrome/MapChromeElement";
import type { MapController } from "../controller/types";
import { useReadingDirection } from "../hooks/useReadingDirection";
import { useMap } from "../host";
import type { MapRegion } from "../host/mapRegion";
import { chromeIdsOf } from "../ids/chromeIds";
import { useScopedId } from "../ids/useScopedId";
import { type DataLayers, useIdentifyFeedback } from "../layers";
import { Leaf } from "../lit/Leaf";
import { useLoadedPrivateElements } from "../lit/usePrivateElements";
import { useSheetPartServices } from "../panels";
import {
  useMessages,
  usePreferences,
  useRoutingProvider,
  useSearchProvider,
  useSettings,
  useSuggestionProvider,
} from "../services";
import {
  type UseDirections,
  type UseDraw,
  type UseLocate,
  type UseMeasure,
  useDirectionsServiceReads,
} from "../tools";
import { createFreeCentreReader } from "../tools/Directions/freeCentreTarget";
import { useAnnounce } from "../ui";
import {
  chromeSlots,
  createChromeWords,
  creditsOf,
  sheetTitleOf,
} from "./chromeSlots";
import { type HostContent, useHostText } from "./hostText";
import { asksLayers } from "./mountedShortcuts";
import { mountedTour } from "./mountedTour";
import { mountedSheetProps } from "./sheetProps";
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
  /**
   * The map region, from `MapView`'s `chrome` render prop. It is drawn into
   * the box the chrome element draws for it, for as long as this chrome lasts,
   * and started once it has been.
   */
  readonly region: MapRegion;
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
 * Everything floating over one mounted map, laid out by the chrome element
 * (`MapChromeElement`): the always-present zoom, compass, credits and scale,
 * and what the tools add. This reads what the services say, with hooks, and
 * hands the element one set of properties (`chromePart`); the element draws
 * the parts and tells the session what it drew. The focus targets are made
 * here and handed to the parts that register a control, and focus is moved
 * here: the controller only says which control it goes back to.
 */
export function MountedChrome({
  session,
  chromeState,
  region,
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
  const ids = chromeIdsOf(useScopedId("chrome"));
  const readingDirection = useReadingDirection();
  const focus = useFocusTargets(map.focusMap);
  const announce = useAnnounce();
  const chromeRef = useRef<MapChromeElement>(null);
  const [freeCentre] = useState(createFreeCentreReader);
  const sheetReads = {
    directions: useDirectionsServiceReads(),
    parts: useSheetPartServices(map.adapter),
  };
  const elements = useLoadedPrivateElements();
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

  // The map is drawn into the box the chrome element holds for it, from the
  // layout effect after the element has drawn (a child's effects run first), and
  // taken out when this chrome goes: the region's life is this component's, not
  // the element's, which can be moved in the page.
  const chromeReady = elements.status === "ready";
  useLayoutEffect(() => {
    const box = chromeReady ? chromeRef.current?.backgroundBox : null;
    if (!box) {
      return;
    }
    region.mount(box);
    return region.unmount;
  }, [region, chromeReady]);
  // After the effects of what is connected to the engine, which the owner's
  // `ready` promise relies on: the engine is reported as drawing only once the
  // interface around it is in place.
  useEffect(() => {
    region.start();
  }, [region]);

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
      chromeRef.current?.focusPinCard();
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
    ids,
    lookingUp,
    tour: tourParts,
    onNoticeAction,
    zoomBy,
    words: wordsMemo.words({
      messages,
      label: map.label,
      basemap,
      credits,
      creditsLink: text.creditsLink,
      layers: layers.layers,
    }),
  });
  const sheet = hasSheet
    ? mountedSheetProps(
        {
          direction: readingDirection,
          id: ids.sheet,
          idPrefix: ids.sheetParts,
          title: sheetTitleOf(
            state.sheetGroup,
            hasMapOptions,
            messages,
            map.label,
          ),
          controller,
          state,
          tools,
          hasLayers,
          layers,
          draw,
          directions,
          map,
          freeCentre,
          sheetServices,
          online,
          messages,
          announce,
          reducedMotion,
          units: settings.units,
          text,
          imageCredits: creditsLine(basemap, credits),
          onStartTour: tourParts.start,
          brand,
          restoreFocus: () => {
            // A resumed measure toolbar takes focus once its switch has
            // drawn, unless something has taken it first, so the effect
            // above puts it back on Measure once the toolbar has mounted.
            if (!controller.getState().measuring) {
              returnFocus();
            }
          },
          reads: sheetReads,
        },
        session,
        chromeState,
      )
    : undefined;

  return (
    <Leaf
      part={chromePart}
      elementRef={chromeRef}
      props={{
        session,
        state: chromeState,
        modal: state.sheetModal,
        mainLandmark,
        tourSide: tourParts.side,
        topStart: slots.topStart,
        tour: slots.tour?.(chromeState),
        endStack: slots.endStack(chromeState),
        sheet,
        mapKey: slots.mapKey?.(chromeState),
        bottomStart: slots.bottomStart(chromeState),
        bottomCentre: slots.bottomCentre,
        bottomEnd: slots.bottomEnd,
      }}
    />
  );
}
