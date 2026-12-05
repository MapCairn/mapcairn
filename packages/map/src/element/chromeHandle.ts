// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type BasemapCatalogue,
  creditsLine,
  type DevicePreferencesValue,
  type LatLng,
  type MessageCatalogue,
} from "@mapcairn/core";
import {
  type ChromeSession,
  type ChromeState,
  chromePart,
  createFocusTargets,
} from "../chrome";
import { configureView } from "../chrome/MapChrome/chromePart";
import { chromeGeometryOf } from "../chrome/MapChrome/chromeSelectors";
import type { MapChromeElement } from "../chrome/MapChrome/MapChromeElement";
import type { MapController, MapControllerState } from "../controller/types";
import type { MapContextValue } from "../host";
import type { MapRegion } from "../host/mapRegion";
import type { chromeIdsOf } from "../ids/chromeIds";
import type { DataLayers } from "../layers";
import { createIdentifyFeedback } from "../layers/identifyFeedback";
import { placeAt } from "../layers/reveal";
import type { PrivateElementTags } from "../lit/privateElements";
import type { SheetPartServices } from "../panels";
import { createWaitFeedback } from "../session/waitFeedback";
import type {
  DirectionsView,
  DrawView,
  LocateView,
  MeasureView,
} from "../tools";
import type { DirectionsServiceReads } from "../tools/Directions/directionsServices";
import { createFreeCentreReader } from "../tools/Directions/freeCentreTarget";
import { LOCATE_FEEDBACK_MS } from "../tools/locate/locateStatus";
import type { Announce } from "../ui";
import {
  type ChromeSlotInputs,
  chromeSlots,
  createChromeWords,
  creditsOf,
  sheetTitleOf,
  viewSlots,
} from "./chromeSlots";
import type { HostContent, HostText } from "./hostText";
import { createMapReader } from "./mapReader";
import { asksLayers } from "./mountedShortcuts";
import { mountedTour } from "./mountedTour";
import { createPinReveal } from "./pinReveal";
import { mountedSheetProps } from "./sheetProps";
import type { SheetServices } from "./sheetServices";
import { showFix } from "./showFix";
import type { MapTool } from "./tools";
import { createZoomAnnouncement } from "./zoomAnnouncement";

/** What one mounted chrome is made with, and keeps for as long as it lasts. */
export interface MountedChromeFixed {
  /** The names the private elements were defined under, once loaded. */
  readonly tags: PrivateElementTags;
  /** The session that measures this map's chrome. */
  readonly session: ChromeSession;
  /** The map region, drawn into the box the chrome element holds for it. */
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
  /** Says the pointer has left the map and the readout. */
  readonly onCursorLeave: () => void;
}

/** What the chrome reads and changes now, which its owner reads from the services and the sessions. */
export interface MountedChromeLive {
  readonly map: MapContextValue;
  readonly text: HostText;
  readonly messages: MessageCatalogue;
  readonly announce: Announce;
  /** The settings the chrome reads. */
  readonly settings: {
    readonly zoomButtons: ChromeSlotInputs["zoomButtons"];
    readonly units: ChromeSlotInputs["units"];
  };
  /** The preferences the chrome reads. */
  readonly preferences: DevicePreferencesValue;
  readonly routingCredits: ChromeSlotInputs["routingCredits"];
  readonly searchProvider: ChromeSlotInputs["searchProvider"];
  readonly suggestionProvider: ChromeSlotInputs["suggestionProvider"];
  readonly ids: ReturnType<typeof chromeIdsOf>;
  readonly direction: ChromeSlotInputs["direction"];
  /** What the controller says now. */
  readonly state: MapControllerState;
  /** What the chrome session says now. */
  readonly chromeState: ChromeState;
  readonly layers: DataLayers;
  readonly measure: MeasureView;
  readonly draw: DrawView;
  readonly directions: DirectionsView;
  readonly locate: LocateView;
  /** Where the pointer is over the map, or null when it is not. */
  readonly cursor: ChromeSlotInputs["cursor"];
  readonly sheetReads: {
    readonly directions: DirectionsServiceReads;
    readonly parts: SheetPartServices;
  };
}

/** What a pan, a zoom or a pointer move changes of {@link MountedChromeLive}. */
export type MountedChromeView = Pick<MountedChromeLive, "map" | "cursor">;

/** One mounted map's chrome, held by plain code. */
export interface MountedChromeHandle {
  /** The chrome element. Put it in the page where the chrome goes, then call {@link update}. */
  readonly element: HTMLElement;
  /**
   * Draws the chrome from what the services and sessions say now, and runs
   * what that changes: the map's region is drawn in on the first
   * call once the element is in the page, and each later call follows what
   * changed since the last.
   */
  readonly update: (live: MountedChromeLive) => void;
  /**
   * Draws what a pan, a zoom or a pointer move changes, which is the scale
   * bar, the coordinates, the credits and, when the compass or the zoom
   * buttons change, the end stack, and runs the zoom announcement. It does
   * what {@link update} does for these alone, so a move does not draw the
   * search pill, the sheet and the rest again. Call it only when nothing but
   * the view and the cursor differs from the last {@link update}.
   */
  readonly updateView: (next: MountedChromeView) => void;
  /** Starts the map's engine. Call it after the commit that drew the chrome, once what is connected to the engine is in place. */
  readonly start: () => void;
  /** Takes back what the chrome lent and stops what it started. The element stays for its owner to remove. */
  readonly destroy: () => void;
}

/**
 * Remembers the inputs of a step and runs it, after the last run's cleanup,
 * only when one of them is not the same as the last time.
 */
export function createWhenChanged() {
  let last: readonly unknown[] | undefined;
  let cleanup: (() => void) | undefined;
  return {
    run(deps: readonly unknown[], step: () => unknown): void {
      if (last?.every((value, index) => Object.is(value, deps[index]))) {
        return;
      }
      last = deps;
      cleanup?.();
      const result = step();
      cleanup =
        typeof result === "function" ? (result as () => void) : undefined;
    },
    stop(): void {
      last = undefined;
      cleanup?.();
      cleanup = undefined;
    },
  };
}

/**
 * Everything floating over one mounted map, laid out by the chrome element
 * (`MapChromeElement`): the always-present zoom, compass, credits and scale,
 * and what the tools add. It is given what the services and sessions say each
 * time they change (`update`), hands the element one set of properties
 * (`chromePart`), and runs what follows from a change: the connection to the
 * controller, the reports of what the map could not do, moving focus back and
 * to a new pin's card, the zoom announcement and the first view of a fix. The
 * focus targets are made here and handed to the parts that register a
 * control, and focus is moved here: the controller only says which control it
 * goes back to.
 */
export function createMountedChrome(
  fixed: MountedChromeFixed,
): MountedChromeHandle {
  const { controller, region, tools, hasLayers } = fixed;
  let live: MountedChromeLive | undefined;
  /** What the last full draw gave the slots, which a view change draws from again with a new view. */
  let slotInputs: ChromeSlotInputs | undefined;
  const chrome = document.createElement(
    fixed.tags[chromePart.element],
  ) as MapChromeElement;
  chrome.className = chromePart.className ?? "";
  const focus = createFocusTargets(() => {
    live?.map.focusMap();
  });
  const freeCentre = createFreeCentreReader();
  const words = createChromeWords();
  const feedback = createIdentifyFeedback();
  const locateWait = createWaitFeedback(LOCATE_FEEDBACK_MS);
  const revealPin = createPinReveal();
  const zoom = createZoomAnnouncement(
    (message) => live?.announce(message),
    () => live?.map.view.zoom ?? 0,
  );
  const hasMapOptions = tools.has("map-options");
  const hasSheet =
    hasMapOptions ||
    tools.has("settings") ||
    tools.has("directions") ||
    tools.has("draw");
  const identifies = asksLayers(tools, hasLayers);
  const connection = createWhenChanged();
  const tileReport = createWhenChanged();
  const locateReport = createWhenChanged();
  const engineReport = createWhenChanged();
  const fix = createWhenChanged();
  const userZooms = createWhenChanged();
  const surface = createWhenChanged();
  const pinFocus = createWhenChanged();
  const identifying = createWhenChanged();
  const locating = createWhenChanged();
  const zoomWatch = createWhenChanged();
  let drawn = false;
  let destroyed = false;

  /** The place in the middle of what the open sheet or side panel leaves free, as last measured. */
  const freeCentreNow = (): LatLng | null => {
    if (!live?.map.adapter) {
      return null;
    }
    const { chromeState, map, direction } = live;
    const { pixel } = freeCentre.read(
      chromeGeometryOf(chromeState),
      map,
      direction,
    );
    return pixel && placeAt(live.map.adapter, pixel);
  };

  const returnFocus = () => {
    const back = controller.takeFocusReturn();
    if (back) {
      focus.restore(back.target);
    }
  };

  function redraw(): void {
    if (live === undefined || destroyed) {
      return;
    }
    const {
      map,
      text,
      messages,
      announce,
      settings,
      preferences,
      state,
      chromeState,
      layers,
      measure,
      draw,
      directions,
      locate,
    } = live;
    const { reducedMotion, finePointer, online } = preferences;
    const requestZoom = zoom.request;
    const zoomBy = (direction: "in" | "out") => {
      requestZoom();
      if (direction === "in") {
        map.adapter?.zoomIn();
      } else {
        map.adapter?.zoomOut();
      }
    };
    const tourParts = mountedTour(
      controller,
      focus,
      state.tour,
      fixed.content.tour,
      { messages, announce, reducedMotion },
      map,
    );
    const lookingUp = layers.identifying && feedback.getSnapshot();
    const credits = creditsOf({
      directions,
      routingCredits: live.routingCredits,
      messages,
      layers,
    });
    const basemap = fixed.basemaps.resolve(state.basemapId);
    slotInputs = {
      controller,
      state,
      basemaps: fixed.basemaps,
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
      routingCredits: live.routingCredits,
      searchProvider: live.searchProvider,
      suggestionProvider: live.suggestionProvider,
      focus,
      layers,
      measure,
      draw,
      directions,
      locate,
      cursor: live.cursor,
      onCursorLeave: fixed.onCursorLeave,
      direction: live.direction,
      ids: live.ids,
      lookingUp,
      findingLocation: locate.state === "locating" && locateWait.getSnapshot(),
      tour: tourParts,
      onNoticeAction: fixed.onNoticeAction,
      zoomBy,
      words: words.words({
        messages,
        label: map.label,
        basemap,
        credits,
        creditsLink: text.creditsLink,
        layers: layers.layers,
      }),
    };
    const slots = chromeSlots(slotInputs);
    const sheet = hasSheet
      ? mountedSheetProps(
          {
            direction: live.direction,
            id: live.ids.sheet,
            idPrefix: live.ids.sheetParts,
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
            sheetServices: fixed.sheetServices,
            online,
            messages,
            announce,
            reducedMotion,
            units: settings.units,
            text,
            imageCredits: creditsLine(basemap, credits),
            onStartTour: tourParts.start,
            brand: fixed.brand,
            restoreFocus: () => {
              // A resumed measure toolbar takes focus once its switch has
              // drawn, unless something has taken it first, so focus goes
              // back to Measure once the toolbar has mounted.
              if (!controller.getState().measuring) {
                returnFocus();
              }
            },
            reads: live.sheetReads,
          },
          fixed.session,
          chromeState,
        )
      : undefined;
    chromePart.configure(chrome, {
      session: fixed.session,
      state: chromeState,
      modal: state.sheetModal,
      mainLandmark: fixed.mainLandmark,
      tourSide: tourParts.side,
      topStart: slots.topStart,
      tour: slots.tour?.(chromeState),
      endStack: slots.endStack(chromeState),
      sheet,
      mapKey: slots.mapKey?.(chromeState),
      bottomStart: slots.bottomStart(chromeState),
      bottomCentre: slots.bottomCentre,
      bottomEnd: slots.bottomEnd,
    });
    chrome.flush();
  }

  /** The steps that follow from what changed, in the order the chrome has always run them. */
  function follow(next: MountedChromeLive): void {
    const { map, state, layers, locate, draw, measure, directions } = next;
    if (!drawn) {
      // The map is drawn into the box the chrome element holds for it, once
      // the element has drawn, and taken out when this chrome goes: the
      // region's life is the chrome's, not the element's, which can be moved
      // in the page.
      const box = chrome.backgroundBox;
      if (!box) {
        throw new Error(
          "The chrome element has no box for the map to draw into.",
        );
      }
      region.mount(box);
      drawn = true;
    }
    connection.run(
      [
        next.announce,
        measure.addPoint,
        measure.clear,
        draw.onMapClick,
        draw.discardDraft,
        directions.addStop,
        map.adapter,
        layers.identifyAt,
        layers.choose,
        layers.cancelIdentify,
      ],
      () =>
        controller.connect(
          createMapReader({
            announce: next.announce,
            measure,
            draw,
            directions,
            layers,
            adapter: map.adapter,
            identifies,
            freeCentre: freeCentreNow,
          }),
        ),
    );
    identifying.run([layers.identifying], () =>
      feedback.set(layers.identifying),
    );
    locating.run([locate.state === "locating"], () =>
      locateWait.set(locate.state === "locating"),
    );
    tileReport.run([map.tileError], () =>
      controller.tileErrorChanged(map.tileError),
    );
    locateReport.run([locate.state === "error"], () =>
      controller.locateErrorChanged(locate.state === "error"),
    );
    const engineReason =
      fixed.content.engineNotice !== undefined
        ? (map.error?.reason ?? null)
        : null;
    engineReport.run([engineReason], () =>
      controller.engineErrorChanged(engineReason),
    );
    fix.run([map.adapter, locate.fix], () => showFix(map.adapter, locate.fix));
    userZooms.run([map.onUserZoom], () => map.onUserZoom(zoom.request));
    zoomWatch.run([map.view.zoom], () => zoom.zoomChanged());
    // Focus goes back to the opener once an explicitly closed surface is gone.
    surface.run([state.surface.surface], returnFocus);
    // A new pin that its sheet or side panel would hide is brought into view.
    revealPin({
      request: state.surface.surface === "pin" ? state.pinFocusRequest : 0,
      pin: state.pin,
      map: map.adapter,
      geometry: {
        ...chromeGeometryOf(next.chromeState),
        direction: next.direction,
      },
    });
    // A newly dropped pin takes focus on its card's heading. The sheet asks
    // the content for it once the card has drawn, after the title took focus,
    // so it wins over the sheet's title.
    pinFocus.run([state.pinFocusRequest], () => {
      if (state.pinFocusRequest > 0) {
        chrome.focusPinCard();
      }
    });
  }

  const stopFeedback = feedback.subscribe(redraw);
  const stopLocateWait = locateWait.subscribe(redraw);

  return {
    element: chrome,
    update(next) {
      if (destroyed) {
        return;
      }
      live = next;
      redraw();
      follow(next);
    },
    updateView(next) {
      if (destroyed || live === undefined || slotInputs === undefined) {
        return;
      }
      const before = slotInputs.map;
      live = { ...live, ...next };
      slotInputs = { ...slotInputs, ...next };
      const slots = viewSlots(slotInputs);
      // The chrome's layout is the last full draw's: a measurement that follows
      // asks for a full draw of its own, so the readout may use the previous
      // layout for one frame.
      const { chromeState } = live;
      const { map } = next;
      const endStackChanged =
        map.canZoomIn !== before.canZoomIn ||
        map.canZoomOut !== before.canZoomOut ||
        map.view.bearing !== before.view.bearing;
      configureView(chrome, {
        endStack: endStackChanged ? slots.endStack(chromeState) : undefined,
        bottomStart: slots.bottomStart(chromeState),
        bottomEnd: slots.bottomEnd,
      });
      chrome.flush();
      zoomWatch.run([map.view.zoom], () => zoom.zoomChanged());
    },
    start() {
      // After what is connected to the engine, which the owner's `ready`
      // promise relies on: the engine is reported as drawing only once the
      // interface around it is in place.
      if (!destroyed) {
        region.start();
      }
    },
    destroy() {
      if (destroyed) {
        return;
      }
      destroyed = true;
      live = undefined;
      stopFeedback();
      feedback.dispose();
      stopLocateWait();
      locateWait.dispose();
      zoom.dispose();
      for (const step of [
        connection,
        tileReport,
        locateReport,
        engineReport,
        fix,
        userZooms,
        surface,
        pinFocus,
        identifying,
        locating,
        zoomWatch,
      ]) {
        step.stop();
      }
      if (drawn) {
        region.unmount();
      }
      chrome.remove();
    },
  };
}
