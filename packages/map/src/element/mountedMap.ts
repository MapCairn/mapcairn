// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type AttributionEntry,
  type BasemapCatalog,
  type BasemapDefinition,
  type Bounds,
  BUILT_IN_BASEMAP_CATALOG,
  type DevicePreferencesValue,
  DRAW_KEY_HELP,
  isPaletteKey,
  type LatLng,
  type MapAdapter,
  type MapClickEvent,
  type MapCommand,
  type MapEngineError,
  type MapFeatureClick,
  type MessageCatalog,
  type MessageStore,
  type ReadingDirection,
  resolveTheme,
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
import { fitClearOfChrome } from "../layers/reveal";
import { DEFAULT_FORMATTERS } from "../layers/selectionSession";
import { privateElements } from "../lit/privateElements";
import {
  createMountedPalette,
  type MountedPalette,
} from "../palette/mountedPalette";
import {
  paletteKeyPlatform,
  paletteShortcutOf,
} from "../palette/paletteShortcut";
import {
  automaticLanguageOf,
  sheetPartServicesOf,
} from "../panels/SheetContent/sheetPartServices";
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
import { createSettledFit } from "./settledFit";
import type { SheetServices } from "./sheetServices";
import type { MapTool } from "./tools";
import { onlyTheViewDiffers } from "./viewChange";

/** Services whose search is there, if only as the one that finds nothing. */
export type SearchableServices = Services & Required<Pick<Services, "search">>;

/** What one mounted map's interface is drawn from. */
export interface MountedMapInputs {
  /** The element the interface is drawn in. */
  readonly element: HTMLElement;
  /** The services the map draws with, with the engine's factory already tapped and a search that stands in when the host gave none. */
  readonly services: SearchableServices;
  /** The page's message store, which says which language the interface is in. */
  readonly messageStore: MessageStore;
  /** Which basemaps are not working, which the page made and disposes. */
  readonly basemapAvailability: BasemapAvailabilityStore;
  /** The ids of this map. */
  readonly ids: IdFactory;
  /** The ports that only stand in for one. */
  readonly standIns: ReadonlySet<keyof Services>;
  /** The shapes, the stops, the location, the layers and the announcer, which the mount holds. */
  readonly sessions: MountSessions;
  /** What the interface does. */
  readonly controller: MapController;
  readonly basemaps: BasemapCatalog;
  readonly label: string | undefined;
  /** The id of the map region, if the page gave one. */
  readonly regionId: string | undefined;
  /** Whether the map is wrapped in the page's `main` landmark. */
  readonly mainLandmark: boolean;
  /** The element's container for the sheet's brand, if it lends one. */
  readonly brand: HTMLElement | undefined;
  /** The words and links the page gave. */
  readonly content: HostContent;
  /** The enabled commands of the command palette, in display order. */
  readonly readCommands: () => readonly MapCommand[];
  readonly onNoticeAction: () => void;
  /** The tools to compose. Zoom, the compass, the credits and the scale are always there. */
  readonly tools: ReadonlySet<MapTool>;
  /** Whether the page gave layers. */
  readonly hasLayers: boolean;
  /** What the sheet's Layers and Shapes sections reach the page with. */
  readonly sheetServices: SheetServices;
  readonly onViewChange: (view: ViewState) => void;
  readonly onClick: (position: LatLng) => void;
  readonly onFeatureClick: (tap: MapFeatureClick) => void;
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
  /** Shows a box on the map, clear of the sheet, the side panel and the bar. Does nothing while the engine is not there. */
  readonly fitTo: (bounds: Bounds) => void;
  /** Shows the command palette. Does nothing until the interface is drawn, or after it is taken down. */
  readonly openCommandPalette: () => void;
  /** Takes everything down: the interface, what it follows and the live regions. */
  readonly destroy: () => void;
}

/** How many passes one change may start before the map leaves the rest to the next change, so parts that keep changing each other cannot lock the page. */
const MAX_PASSES_PER_REFRESH = 8;

/** The frames after a fit in which it follows a toolbar that is still arriving: one draws what was just asked of the interface, the next measures it. */
const FIT_SETTLE_FRAMES = 2;

/** The elements a person types into, so a key typed there is theirs and not the shortcut's. */
const EDITABLE =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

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
  const hasPinTool = tools.has("layers");
  const identifies = asksLayers(tools, hasLayers);
  const shortcut = paletteShortcutOf(paletteKeyPlatform());
  const hasCommands = tools.has("commands");
  const shortcuts = mountedShortcuts(tools, hasLayers, shortcut);
  /** The extra lines of the hidden keyboard instructions: the palette's key, and the draw keys while drawing. One array each, so the region is handed the same one until the drawing starts or stops. */
  const paletteHelp =
    shortcuts.palette === undefined ? [] : [shortcuts.palette];
  const drawingKeyHelp = [...DRAW_KEY_HELP, ...paletteHelp];

  let phase: Phase = "waiting";
  let destroyed = false;
  let cursor: LatLng | null = null;
  let region: MapRegion | undefined;
  /**
   * The adapter built when the interface is drawn, so its credits show from the
   * first frame. The engine's first mount takes it, so no adapter is built
   * for the credits alone.
   */
  let spareAdapter: MapAdapter | undefined;
  let engineCredits: readonly AttributionEntry[] = [];
  const nextAdapter = (): MapAdapter => {
    const adapter = spareAdapter ?? services.createMapAdapter();
    spareAdapter = undefined;
    return adapter;
  };
  let chrome: MountedChromeHandle | undefined;
  let regionContent: RegionContent | undefined;
  let cannotStart: CannotStart | undefined;
  let chromeHost: HTMLElement | undefined;
  let palette: MountedPalette | undefined;
  let stopPaletteKey: AbortController | undefined;
  let stopWaiting: (() => void) | undefined;
  let stopEngine: (() => void) | undefined;
  /** The engine's state as the last full draw saw it, which a view change is compared with. */
  let drawnMap: MapContextValue | undefined;
  let stopSessions: readonly (() => void)[] = [];
  let unwire: (() => void) | undefined;
  let chromeFrame: number | undefined;
  let refreshing = false;
  let pending = false;
  let lastEngine: ReturnType<MapRegion["session"]["getSnapshot"]> | undefined;
  let lastMap: MapContextValue | undefined;
  const settledFit = createSettledFit(
    chromeSession,
    (bounds) => {
      const adapter = lastMap?.adapter;
      if (!destroyed && adapter) {
        fitClearOfChrome(adapter, bounds, {
          ...chromeGeometryOf(chromeSession.getState()),
          direction: pageReadingDirection.getSnapshot(),
        });
      }
    },
    FIT_SETTLE_FRAMES,
    () => !destroyed,
  );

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
          createAdapter: nextAdapter,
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
            inputs.onClick(event.position);
          },
        },
        messages,
        label: inputs.label,
        cursor: state.takesTaps ? ("crosshair" as const) : ("grab" as const),
        // The draw keys come before the map's own, and only while drawing.
        keyHelp: state.drawing ? drawingKeyHelp : paletteHelp,
        shortcuts,
        onKeyCommand: drawn.keyCommand,
        onPointerMove: (position: LatLng | null) => {
          cursor = position;
          refreshCursor();
        },
        onLongPress: hasPinTool
          ? (event: MapLongPressEvent) => controller.longPress(event.latlng)
          : undefined,
        onDropPinKey: hasPinTool ? controller.dropPinAtCenter : undefined,
        onIdentifyKey: identifies ? controller.identifyAtCenter : undefined,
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
    const directions = readDirections(
      sessions.directions,
      sessions.directions.getSnapshot(),
      services.routing,
    );
    const locate = readLocate(sessions.locate, sessions.locate.getSnapshot());
    const chromeState = chromeSession.getState();
    const map = mapOf(region);
    drawnMap = map;

    region.update(forRegion);
    palette?.update(messages);
    chrome.update({
      map,
      text: hostTextOf(messages, inputs.content),
      messages,
      announce,
      settings,
      preferences,
      routingCredits: services.routing?.credits,
      engineCredits,
      searchProvider: services.search,
      suggestionProvider: services.suggestions,
      ids: chromeIds,
      direction,
      state,
      chromeState,
      layers,
      selection,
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
        catalog: services.basemaps ?? BUILT_IN_BASEMAP_CATALOG,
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
        automaticLanguage: automaticLanguageOf(
          services.languages,
          preferences.languages,
        ),
        languageLoad: read.languageLoad,
        direction,
      }),
    };
  }

  /** What the region's content is told. */
  function contentInputsOf(read: {
    readonly messages: MessageCatalog;
    readonly state: MapControllerState;
    readonly drawn: DrawView;
    readonly layers: DataLayers;
    readonly selection: FeatureSelectionState | null;
    readonly locate: LocateView;
    readonly directions: DirectionsView;
    readonly chromeState: ChromeState;
    readonly direction: ReadingDirection;
  }): RegionContentInputs {
    const { messages, state, drawn, layers, locate, directions } = read;
    return {
      bindings: {
        layers: hasLayers
          ? {
              session: sessions.layers,
              options: {
                messages,
                formatters: DEFAULT_FORMATTERS,
                ignoreTaps: state.takesTaps,
                onFeatureClick: (featureClick: MapFeatureClick) => {
                  if (identifies) {
                    controller.featureClickped();
                  }
                  inputs.onFeatureClick(featureClick);
                },
              },
            }
          : null,
        draw: drawn,
      },
      geometry: chromeGeometryOf(read.chromeState),
      direction: read.direction,
      result: directions.result,
      theme: resolveTheme(
        services.settings.get().theme,
        services.theme.getSystemTheme(),
      ),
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
              accuracyMeters: locate.fix.accuracyMeters,
            }
          : null,
      centerCrosshair: state.drawing,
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
      phase !== "drawn" ||
      refreshing ||
      chrome === undefined ||
      region === undefined ||
      drawnMap === undefined ||
      !onlyTheViewDiffers(drawnMap, region.session.getSnapshot())
    ) {
      refresh();
      return;
    }
    chrome.updateView({ map: mapOf(region), cursor });
  }

  /**
   * A pointer move draws the readout alone, except while a tool that draws
   * under the pointer is in use: the draw overlay follows it.
   */
  function refreshCursor(): void {
    if (controller.getState().drawing) {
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

  /**
   * Opens the palette on its shortcut, and claims the key whenever it matches,
   * the palette open or not, so the browser's own Ctrl+K never runs over the
   * dialog. On an embedded map the listener is on the map's element alone, so
   * it fires while focus is inside the map and never takes the key from the
   * page, and two maps on one page do not both open. A map that is the whole
   * page listens on the document, so the shortcut works from a fresh load,
   * with focus on the page itself, and still leaves a field outside the map to
   * its own use.
   */
  function listenForPaletteKey(): void {
    stopPaletteKey = new AbortController();
    const options = { signal: stopPaletteKey.signal };
    const onPage = inputs.mainLandmark;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (
        palette === undefined ||
        !isPaletteKey(event, shortcut.platform) ||
        (onPage && typesOutsideMap(event.target))
      ) {
        return;
      }
      event.preventDefault();
      if (!palette.isOpen()) {
        palette.open();
      }
    };
    if (onPage) {
      element.ownerDocument.addEventListener("keydown", onKeyDown, options);
      return;
    }
    element.addEventListener("keydown", onKeyDown, options);
  }

  /** Whether the key was typed in a field of the page outside the map, which keeps it. */
  function typesOutsideMap(target: EventTarget | null): boolean {
    return (
      target instanceof HTMLElement &&
      !element.contains(target) &&
      target.matches(EDITABLE)
    );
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
      shortcut,
      onOpenCommands: () => palette?.open(),
    });
    spareAdapter = services.createMapAdapter();
    engineCredits = spareAdapter.credits;
    stopEngine = region.session.subscribe(refreshView);
    chromeHost = document.createElement("span");
    chromeHost.className = elementHost;
    chromeHost.append(chrome.element);
    element.insertBefore(chromeHost, live.polite);
    palette = createMountedPalette({
      tags,
      parent: element,
      before: live.polite,
      readCommands: inputs.readCommands,
      focusMap: () => drawnMap?.focusMap(),
      holdAnnouncer: sessions.live.hold,
      searchFor: tools.has("search") ? controller.searchFor : undefined,
      messages,
      shortcut: hasCommands ? shortcut : undefined,
      finePointer: () => services.preferences.get().finePointer,
    });
    if (hasCommands) {
      listenForPaletteKey();
    }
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
    spareAdapter?.destroy();
    spareAdapter = undefined;
    cancelChromeFrame();
    settledFit.cancel();
    chrome?.destroy();
    chrome = undefined;
    regionContent?.destroy();
    regionContent = undefined;
    region = undefined;
    stopPaletteKey?.abort();
    stopPaletteKey = undefined;
    palette?.destroy();
    palette = undefined;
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
    // The route is drawn in the resolved theme's colors, which the system
    // theme decides while the setting is "system".
    services.theme.subscribe(refresh),
    services.preferences.subscribe(refresh),
    basemapAvailability.subscribe(refresh),
    pageReadingDirection.subscribe(refresh),
    sessions.draw.subscribe(refresh),
    sessions.directions.subscribe(refresh),
    sessions.layers.subscribe(refresh),
    sessions.selection.subscribe(refresh),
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
    fitTo: settledFit.fit,
    openCommandPalette: () => {
      if (!destroyed) {
        palette?.open();
      }
    },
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
