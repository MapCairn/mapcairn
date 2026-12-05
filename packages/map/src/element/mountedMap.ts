// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapCatalogue,
  type BasemapDefinition,
  BUILT_IN_BASEMAP_CATALOGUE,
  type DevicePreferencesValue,
  DRAW_KEY_HELP,
  type LatLng,
  type MapClickEvent,
  type MapEngineError,
  type MapFeatureTap,
  type MessageCatalogue,
  type MessageStore,
  type ReadingDirection,
  type Services,
  type Settings,
  type ViewState,
} from "@mapcairn/core";
import {
  type ChromeSession,
  type ChromeState,
  chromeGeometryOf,
  createChromeSession,
} from "../chrome";
import { elementHost } from "../chrome/MapChrome/MapChrome.css";
import type { MapController, MapControllerState } from "../controller/types";
import { type CannotStart, createCannotStart } from "../host/cannotStart";
import type { MapLongPressEvent } from "../host/longPress";
import type { MapContextValue } from "../host/mapContextValue";
import { createMapRegion, type MapRegion } from "../host/mapRegion";
import { ELEMENTS_LOAD_TIMEOUT_MS, startWaitLimit } from "../host/waitLimit";
import { chromeIdsOf } from "../ids/chromeIds";
import type { IdFactory } from "../ids/idFactory";
import type { FeatureSelectionState } from "../layers";
import type { DataLayers } from "../layers/dataLayers";
import { createDataLayersReader } from "../layers/dataLayersReader";
import { createFeatureSelectionReader } from "../layers/featureSelectionReader";
import { DEFAULT_FORMATTERS } from "../layers/selectionSession";
import { privateElements } from "../lit/privateElements";
import { sheetPartServicesOf } from "../panels/SheetContent/sheetPartServices";
import {
  type ActiveMessagesView,
  createActiveMessageSource,
  type LanguageLoad,
} from "../services/activeMessageSource";
import type { BasemapAvailabilityStore } from "../services/basemapAvailabilityStore";
import { directionsServiceReadsOf } from "../tools/Directions/directionsServices";
import {
  type DirectionsView,
  readDirections,
} from "../tools/Directions/directionsView";
import { createDrawReader } from "../tools/DrawToolbar/drawReader";
import type { DrawView } from "../tools/DrawToolbar/drawView";
import { type LocateView, readLocate } from "../tools/locate/locateReader";
import {
  type MeasureView,
  readMeasure,
} from "../tools/MeasureToolbar/measureView";
import type { Announce } from "../ui/LiveRegion";
import { createLiveRegions } from "../ui/LiveRegion/liveRegions";
import {
  createMountedChrome,
  type MountedChromeHandle,
  type MountedChromeLive,
} from "./chromeHandle";
import { type HostContent, hostTextOf } from "./hostText";
import { asksLayers, mountedShortcuts } from "./mountedShortcuts";
import type { MountSessions } from "./mountSessions";
import { pageReadingDirection } from "./readingDirection";
import {
  createRegionContent,
  type RegionContent,
  type RegionContentInputs,
} from "./regionContent";
import type { SheetServices } from "./sheetServices";
import type { MapTool } from "./tools";
import { onlyTheViewDiffers } from "./viewChange";

/**
 * The shortest time between two draws of the scale bar, the coordinates and
 * the credits for a moving view or pointer, 20 a second. They are cosmetic
 * readouts that a visitor cannot read faster, and the last change is always
 * drawn once the interval has passed.
 */
const VIEW_DRAW_INTERVAL_MS = 50;

/** What one mounted map's interface is drawn from. */
export interface MountedMapInputs {
  /** The element the interface is drawn in. */
  readonly element: HTMLElement;
  /** The services the map draws with, with the engine's factory already tapped. */
  readonly services: Services;
  /** The page's message store, which says which language the interface is in. */
  readonly messageStore: MessageStore;
  /** Which basemaps are not working, which the page made and disposes. */
  readonly basemapAvailability: BasemapAvailabilityStore;
  /** The ids of this map. */
  readonly ids: IdFactory;
  /** The ports that only stand in for one. */
  readonly standIns: ReadonlySet<keyof Services>;
  /** The measurement, the shapes, the stops, the location, the layers and the announcer, which the mount holds. */
  readonly sessions: MountSessions;
  /** What the interface does. */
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
  /** Whether the page gave layers. */
  readonly hasLayers: boolean;
  /** What the sheet's Layers and Shapes sections reach the page with. */
  readonly sheetServices: SheetServices;
  readonly onViewChange: (view: ViewState) => void;
  readonly onClick: (position: LatLng) => void;
  readonly onFeatureTap: (tap: MapFeatureTap) => void;
  readonly onEngineError: (error: MapEngineError) => void;
  /**
   * Joins what the interface drew to the handle and the controller. Called
   * once at the start, after the layers are connected; what it returns is
   * called when the interface goes.
   */
  readonly onDrawn: () => () => void;
}

/** One mounted map's interface, held by plain code. */
export interface MountedMap {
  /** Takes everything down: the interface, what it follows and the live regions. */
  readonly destroy: () => void;
}

/** No extra key help. One array, so a map that is not drawing hands the region the same one. */
const NO_KEY_HELP: readonly never[] = [];

/** How many passes one change may start before the map leaves the rest to the next change, so parts that keep changing each other cannot lock the page. */
const MAX_PASSES_PER_REFRESH = 8;

/** Where the interface stands: waiting for its private elements, drawn, or showing the notice. */
type Phase = "waiting" | "drawn" | "failed";

/**
 * One map's interface with no framework: the live regions, the engine's
 * region and the chrome around it, the content of the region, and the notice
 * for a map whose interface could not load. It reads the services, the
 * controller and the sessions where they are, subscribes to each, and hands
 * the parts what they say after every change. It starts the sessions that are
 * driven by the interface, and it waits for the private elements before it
 * draws anything but the live regions, giving up with the notice if they fail
 * or do not arrive in time.
 *
 * @remarks The parts are told in one pass (`refresh`), in this order: the
 *   region, the chrome, the region's content. A change that arrives while a
 *   pass runs is taken in by another pass after it, up to
 *   {@link MAX_PASSES_PER_REFRESH} passes. The chrome's measuring session
 *   calls its listeners at once, from the observers that measured, so the
 *   draw it asks for waits one animation frame (`refreshLater`): never inside
 *   the observer's loop, where a slot it resized would be drawn a frame late,
 *   and before that frame paints, so what a surface moved is measured in the
 *   same frame. Animation frames pause in a hidden tab, where the chrome
 *   catches up when the tab shows again.
 */
export function createMountedMap(inputs: MountedMapInputs): MountedMap {
  const {
    element,
    services,
    messageStore,
    basemapAvailability,
    ids,
    standIns,
    sessions,
    controller,
    basemaps,
    tools,
    hasLayers,
  } = inputs;
  // What the element held is replaced by the interface.
  element.replaceChildren();
  const live = createLiveRegions(sessions.live, element);
  const announce: Announce = sessions.announce;
  const chromeSession: ChromeSession = createChromeSession();
  const messageSource = createActiveMessageSource(services, messageStore);
  const layersReader = createDataLayersReader(sessions.layers);
  const selectionReader = createFeatureSelectionReader(sessions.selection);
  const drawReader = createDrawReader(sessions.draw);
  const chromeIds = chromeIdsOf(ids.next("chrome"));
  const helpId = ids.next("map-help");
  const hasPinTool = tools.has("map-options");
  const identifies = asksLayers(tools, hasLayers);

  let phase: Phase = "waiting";
  let destroyed = false;
  let cursor: LatLng | null = null;
  let region: MapRegion | undefined;
  let chrome: MountedChromeHandle | undefined;
  let regionContent: RegionContent | undefined;
  let cannotStart: CannotStart | undefined;
  let chromeHost: HTMLElement | undefined;
  let stopWaiting: (() => void) | undefined;
  let stopEngine: (() => void) | undefined;
  /** The engine's state as the last full draw saw it, which a view change is compared with. */
  let drawnMap: MapContextValue | undefined;
  /** When the readout and the credits were last drawn for a view change, and the draw waiting for the interval to pass. */
  let lastViewDraw = 0;
  let viewTimer: ReturnType<typeof setTimeout> | undefined;
  let stopSessions: readonly (() => void)[] = [];
  let unwire: (() => void) | undefined;
  let chromeFrame: number | undefined;
  let refreshing = false;
  let pending = false;
  let lastEngine: ReturnType<MapRegion["session"]["getSnapshot"]> | undefined;
  let lastMap: MapContextValue | undefined;

  const messagesView = (): ActiveMessagesView =>
    messageSource.read(services, messageStore.getState());

  const mapOf = (current: MapRegion): MapContextValue => {
    const engine = current.session.getSnapshot();
    if (engine !== lastEngine || lastMap === undefined) {
      lastEngine = engine;
      lastMap = {
        ...engine,
        onUserZoom: current.onUserZoom,
        label: inputs.label,
      };
    }
    return lastMap;
  };

  const regionInputs = (messages: ActiveMessagesView["messages"]) => {
    const state = controller.getState();
    const drawn = drawReader.read({
      units: services.settings.get().units,
      active: state.drawing,
      projection: services.settings.get().projection,
      messages,
    });
    return {
      draw: drawn,
      region: {
        engine: {
          createAdapter: services.createMapAdapter,
          reducedMotion: services.preferences.get().reducedMotion,
          projection: services.settings.get().projection,
          basemap: basemaps.resolve(state.basemapId),
          onViewChange: inputs.onViewChange,
          onEngineError: (error: MapEngineError, failed: BasemapDefinition) => {
            controller.engineFailed(error, failed);
            inputs.onEngineError(error);
          },
          onBasemapApplied: (basemap: BasemapDefinition) => {
            // A basemap that draws again is trusted again.
            basemapAvailability.clear(basemap.id);
            controller.basemapApplied(basemap);
          },
          onBasemapError: controller.basemapFailed,
          onBasemapUnavailable: (basemap: BasemapDefinition) => {
            if (
              controller.basemapUnavailable(
                basemap,
                basemapAvailability.getSnapshot(),
              )
            ) {
              basemapAvailability.markUnavailable(basemap.id);
            }
          },
          onClick: (event: MapClickEvent) => {
            controller.mapClick(event);
            inputs.onClick(event.latlng);
          },
        },
        messages,
        label: inputs.label,
        cursor: state.takesTaps ? ("crosshair" as const) : ("grab" as const),
        // The draw keys come before the map's own, and only while drawing.
        keyHelp: state.drawing ? DRAW_KEY_HELP : NO_KEY_HELP,
        shortcuts: mountedShortcuts(tools, hasLayers),
        onKeyCommand: drawn.keyCommand,
        onPointerMove: (position: LatLng | null) => {
          cursor = position;
          refreshCursor();
        },
        onLongPress: hasPinTool
          ? (event: MapLongPressEvent) => controller.longPress(event.latlng)
          : undefined,
        onDropPinKey: hasPinTool ? controller.dropPinAtCentre : undefined,
        onIdentifyKey: identifies ? controller.identifyAtCentre : undefined,
        onEscape: controller.escape,
      },
    };
  };

  /** Tells every part what the services and the sessions say now. */
  function draw(): void {
    const { messages, load } = messagesView();
    if (phase === "failed") {
      cannotStart?.update(messages);
      return;
    }
    if (region === undefined || chrome === undefined) {
      return;
    }
    const state = controller.getState();
    const settings = services.settings.get();
    const preferences = services.preferences.get();
    const direction = pageReadingDirection.getSnapshot();
    const { draw: drawn, region: forRegion } = regionInputs(messages);
    const layers = layersReader.read(messages.language);
    const selection = selectionReader.read(layers);
    const measure = readMeasure(
      sessions.measure,
      sessions.measure.getSnapshot(),
      settings.units,
      messages,
    );
    const directions = readDirections(
      sessions.directions,
      sessions.directions.getSnapshot(),
      services.routing !== undefined,
    );
    const locate = readLocate(sessions.locate, sessions.locate.getSnapshot());
    const chromeState = chromeSession.getState();
    const map = mapOf(region);
    drawnMap = map;

    region.update(forRegion);
    chrome.update({
      map,
      text: hostTextOf(messages, inputs.content),
      messages,
      announce,
      settings,
      preferences,
      routingCredits: services.routing?.credits,
      searchProvider: services.search,
      suggestionProvider: services.suggestions,
      ids: chromeIds,
      direction,
      state,
      chromeState,
      layers,
      measure,
      draw: drawn,
      directions,
      locate,
      cursor,
      sheetReads: sheetReadsOf({
        map: map.adapter,
        settings,
        preferences,
        direction,
        languageLoad: load ?? undefined,
      }),
    });
    const contentInputs = contentInputsOf({
      messages,
      state,
      drawn,
      layers,
      selection,
      locate,
      measure,
      directions,
      chromeState,
      direction,
    });
    if (regionContent === undefined) {
      const tags = privateElements.state();
      if (tags.status === "ready") {
        regionContent = createRegionContent(region, tags.value, contentInputs);
      }
    } else {
      regionContent.update(contentInputs);
    }
    // After what is drawn, as an effect is after a draw: the selection follows
    // the layers it was just read against.
    selectionReader.follow(layers);
  }

  /** What the sheet's parts take from the services, the device and the map. */
  function sheetReadsOf(read: {
    readonly map: MapContextValue["adapter"];
    readonly settings: Settings;
    readonly preferences: DevicePreferencesValue;
    readonly direction: ReadingDirection;
    readonly languageLoad: LanguageLoad | undefined;
  }): MountedChromeLive["sheetReads"] {
    const { settings, preferences, direction } = read;
    return {
      directions: directionsServiceReadsOf({
        settings,
        preferences,
        searchProvider: services.search,
        searchIsStandIn: standIns.has("search"),
      }),
      parts: sheetPartServicesOf({
        map: read.map,
        catalogue: services.basemaps ?? BUILT_IN_BASEMAP_CATALOGUE,
        unavailable: basemapAvailability.getSnapshot(),
        clearUnavailable: () => basemapAvailability.clear(),
        search: services.search,
        clipboard: services.clipboard,
        clipboardIsStandIn: standIns.has("clipboard"),
        searchIsStandIn: standIns.has("search"),
        finePointer: preferences.finePointer,
        settings,
        update: (patch) => services.settings.set(patch),
        persistent: services.settings.persistent,
        languages: services.languages?.languages,
        languageLoad: read.languageLoad,
        direction,
      }),
    };
  }

  /** What the region's content is told. */
  function contentInputsOf(read: {
    readonly messages: MessageCatalogue;
    readonly state: MapControllerState;
    readonly drawn: DrawView;
    readonly layers: DataLayers;
    readonly selection: FeatureSelectionState | null;
    readonly locate: LocateView;
    readonly measure: MeasureView;
    readonly directions: DirectionsView;
    readonly chromeState: ChromeState;
    readonly direction: ReadingDirection;
  }): RegionContentInputs {
    const { messages, state, drawn, layers, locate, measure, directions } =
      read;
    return {
      bindings: {
        layers: hasLayers
          ? {
              session: sessions.layers,
              options: {
                messages,
                formatters: DEFAULT_FORMATTERS,
                ignoreTaps: state.takesTaps,
                onFeatureTap: (featureTap: MapFeatureTap) => {
                  if (identifies) {
                    controller.featureTapped();
                  }
                  inputs.onFeatureTap(featureTap);
                },
              },
            }
          : null,
        draw: drawn,
      },
      geometry: chromeGeometryOf(read.chromeState),
      direction: read.direction,
      result: directions.result,
      highlights: read.selection?.entries ?? null,
      selected: layers.selected?.feature ?? null,
      drawn:
        drawn.shapes.length > 0
          ? {
              shapes: drawn.shapes,
              selection: drawn.selection,
              handles: drawn.handles,
              hoveredHandle: drawn.hoveredHandle,
              hover: state.drawing ? (cursor ?? undefined) : undefined,
            }
          : null,
      accuracy:
        tools.has("locate") && locate.fix
          ? {
              center: locate.fix.position,
              accuracyMetres: locate.fix.accuracyMetres,
            }
          : null,
      measure: state.measuring
        ? {
            points: measure.points,
            mode: measure.mode,
            hover: cursor ?? undefined,
          }
        : null,
      stops: {
        stops: directions.stops,
        showCrosshair: state.directionsOpen,
      },
      pin: state.pin,
      messages,
      announce,
    };
  }

  /**
   * Draws what a pan, a zoom or a pointer move changes. It happens for every
   * animation frame of a gesture, so while nothing but the view differs from the
   * last full draw it draws only the parts that read the view, and it falls back
   * to a full draw for any other change to the engine.
   */
  function refreshView(): void {
    if (
      destroyed ||
      refreshing ||
      chrome === undefined ||
      region === undefined ||
      drawnMap === undefined ||
      !onlyTheViewDiffers(drawnMap, region.session.getSnapshot())
    ) {
      refresh();
      return;
    }
    const wait = lastViewDraw + VIEW_DRAW_INTERVAL_MS - performance.now();
    if (wait > 0) {
      viewTimer ??= setTimeout(() => {
        viewTimer = undefined;
        refreshView();
      }, wait);
      return;
    }
    lastViewDraw = performance.now();
    chrome.updateView({ map: mapOf(region), cursor });
  }

  /**
   * A pointer move draws the readout alone, except while a tool that draws
   * under the pointer is in use: the measure and draw overlays follow it.
   */
  function refreshCursor(): void {
    const { measuring, drawing } = controller.getState();
    if (measuring || drawing) {
      refresh();
      return;
    }
    refreshView();
  }

  function refresh(): void {
    if (destroyed || phase === "waiting") {
      return;
    }
    if (refreshing) {
      pending = true;
      return;
    }
    refreshing = true;
    try {
      settle();
    } finally {
      refreshing = false;
    }
  }

  /** Draws again for each change a pass caused, up to the bound. */
  function settle(): void {
    for (let pass = 0; pass < MAX_PASSES_PER_REFRESH; pass += 1) {
      pending = false;
      draw();
      if (!pending || destroyed) {
        return;
      }
    }
    console.error(
      "The map's interface kept changing while it was drawn, so the last change waits for the next one.",
    );
  }

  /**
   * The chrome's session notifies from the observer that measured, so the draw
   * it asks for must not run inside the observer's loop. It waits for the next
   * frame's callbacks, which run before that frame paints, so a state a
   * surface published is drawn, and its slots are measured, before it shows.
   */
  function refreshLater(): void {
    cancelChromeFrame();
    chromeFrame = requestAnimationFrame(() => {
      chromeFrame = undefined;
      refresh();
    });
  }

  function cancelChromeFrame(): void {
    if (chromeFrame !== undefined) {
      cancelAnimationFrame(chromeFrame);
      chromeFrame = undefined;
    }
  }

  function drawInterface(
    tags: Parameters<typeof createMountedChrome>[0]["tags"],
  ) {
    phase = "drawn";
    const { messages } = messagesView();
    const { region: first } = regionInputs(messages);
    region = createMapRegion(
      {
        initialView: controller.initialView,
        id: inputs.regionId,
        testId: "map-host",
        helpId,
      },
      first,
    );
    chrome = createMountedChrome({
      tags,
      session: chromeSession,
      region,
      controller,
      basemaps,
      mainLandmark: inputs.mainLandmark,
      brand: inputs.brand,
      content: inputs.content,
      onNoticeAction: inputs.onNoticeAction,
      tools,
      hasLayers,
      sheetServices: inputs.sheetServices,
      onCursorLeave: () => {
        cursor = null;
        refreshCursor();
      },
    });
    stopEngine = region.session.subscribe(refreshView);
    chromeHost = document.createElement("span");
    chromeHost.className = elementHost;
    chromeHost.append(chrome.element);
    element.insertBefore(chromeHost, live.polite);
    refresh();
    // The chrome's own layout has published what it measured by now.
    refresh();
    chrome.start();
    // After the engine has started, which is the order the parts have always
    // had: what the interface drives starts once the interface is drawn.
    stopSessions = [
      sessions.draw.start(),
      sessions.layers.connect(),
      sessions.selection.connect(),
    ];
    unwire = inputs.onDrawn();
  }

  function showNotice(): void {
    phase = "failed";
    const { messages } = messagesView();
    const state = controller.getState();
    cannotStart = createCannotStart({
      parent: element,
      before: live.polite,
      mainLandmark: inputs.mainLandmark,
      basemap: basemaps.resolve(state.basemapId),
      onEngineError: (error, failed) => {
        controller.engineFailed(error, failed);
        inputs.onEngineError(error);
      },
      id: inputs.regionId,
      testId: "map-host",
      label: inputs.label,
      messages,
      announce,
    });
  }

  function elementsChanged(): void {
    if (destroyed || phase !== "waiting") {
      return;
    }
    const state = privateElements.state();
    if (state.status === "loading") {
      return;
    }
    stopWaiting?.();
    stopWaiting = undefined;
    if (state.status === "ready") {
      tryDrawInterface(state.value);
      return;
    }
    showNotice();
  }

  /** Draws the interface, or says the map could not start if a part of it throws, so another map's listener still runs. */
  function tryDrawInterface(
    tags: Parameters<typeof createMountedChrome>[0]["tags"],
  ): void {
    try {
      drawInterface(tags);
    } catch (error) {
      console.error(error);
      dropInterface();
      showNotice();
    }
  }

  /** Takes down what the interface drew and started, in the order it was made. */
  function dropInterface(): void {
    stopEngine?.();
    stopEngine = undefined;
    cancelChromeFrame();
    clearTimeout(viewTimer);
    viewTimer = undefined;
    chrome?.destroy();
    chrome = undefined;
    regionContent?.destroy();
    regionContent = undefined;
    region = undefined;
    chromeHost?.remove();
    chromeHost = undefined;
    for (const stop of stopSessions) {
      stop();
    }
    stopSessions = [];
    unwire?.();
    unwire = undefined;
  }

  const stops = [
    controller.subscribe(refresh),
    messageStore.subscribe(refresh),
    services.settings.subscribe(refresh),
    services.preferences.subscribe(refresh),
    basemapAvailability.subscribe(refresh),
    pageReadingDirection.subscribe(refresh),
    sessions.draw.subscribe(refresh),
    sessions.directions.subscribe(refresh),
    sessions.layers.subscribe(refresh),
    sessions.selection.subscribe(refresh),
    sessions.measure.subscribe(refresh),
    sessions.locate.subscribe(refresh),
    chromeSession.subscribe(refreshLater),
  ];
  const stopElements = privateElements.subscribe(elementsChanged);
  void privateElements.define().then(elementsChanged);
  if (privateElements.state().status === "loading") {
    // Only a view that is holding itself back has a limit to its wait.
    stopWaiting = startWaitLimit(ELEMENTS_LOAD_TIMEOUT_MS, () => {
      if (phase === "waiting") {
        showNotice();
      }
    });
  }

  return {
    destroy: () => {
      if (destroyed) {
        return;
      }
      destroyed = true;
      stopWaiting?.();
      stopElements();
      for (const stop of stops) {
        stop();
      }
      dropInterface();
      cannotStart?.destroy();
      live.destroy();
    },
  };
}
