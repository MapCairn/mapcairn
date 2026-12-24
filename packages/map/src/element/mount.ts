// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type CommandRegistry,
  createCommandRegistry,
  createMessageStore,
  emptyLayerCatalog,
  type MapAdapter,
  type MapEngineError,
  type SearchProvider,
  type Services,
  type ViewState,
} from "@mapcairn/core";
import { createMapController } from "../controller/createMapController";
import { createIdFactory } from "../ids/idFactory";
import { createDataLayersReader } from "../layers/dataLayersReader";
import { createSdkCommandSource } from "../palette/sdkCommands/sdkCommands";
import { activeMessages } from "../services/activeMessageSource";
import { createBasemapAvailabilityStore } from "../services/basemapAvailabilityStore";
import { startTheme } from "../services/startTheme";
import { createAdapterTap } from "./adapterTap";
import { createAskedAdapter } from "./askedAdapter";
import { closeOnEscape } from "./closeOnEscape";
import { keepContainerLanguage } from "./containerLanguage";
import type { MapDefaults } from "./defaults";
import { createHostOverlays } from "./hostOverlays";
import { createInterfaceBridge } from "./interfaceBridge";
import { READ_LANGUAGE, wireInterface } from "./interfaceWiring";
import { type BuiltLayers, buildLayers } from "./layers";
import { MapCairnError } from "./MapCairnError";
import { createMountedMap, type SearchableServices } from "./mountedMap";
import { createMountSessions } from "./mountSessions";
import { sheetServicesOf } from "./sheetServices";
import { showResult } from "./showResult";
import type { MapCairnOptions, MapHandle, MapHandleEvents } from "./types";
import {
  assertBasemap,
  assertLayerEnabled,
  assertMeasurement,
  assertPartialView,
  assertShownResult,
  assertTheme,
  validateOptions,
} from "./validate";
import { assertLayerId, validateOverlay } from "./validateOverlay";

/** The attribute that marks an element that holds a map, and says whether the map has a label. */
const MARKER = "data-mapcairn";

/** What stands in for a search the host did not give. The interface offers nothing that would reach it. */
const NO_SEARCH: SearchProvider = {
  search: () => Promise.resolve([]),
  reverse: () => Promise.resolve(null),
};

type Listeners = {
  [K in keyof MapHandleEvents]: Set<(event: MapHandleEvents[K]) => void>;
};

function warnAboutLabels(
  element: HTMLElement,
  label: string | undefined,
): void {
  if (
    label === undefined &&
    document.querySelector(`[${MARKER}="unlabeled"]`) !== null
  ) {
    console.warn(
      "There is more than one map on this page without a label, so their landmarks share a name. Give each map a label.",
    );
  }
  if (element.getBoundingClientRect().height === 0) {
    console.warn(
      "The map's element has no height, so nothing shows. Give it a height in CSS.",
    );
  }
}

/**
 * The nodes an element lends the map it draws. The element makes each once and
 * keeps it across redraws, so what a host put in it is never lost. The map
 * moves the node into place and never touches its children.
 *
 * @internal
 */
export interface HostSlots {
  /** The container for the brand in the sheet. A row is drawn only while it has content. */
  readonly brand?: HTMLElement;
  /**
   * The command palette's registry. The element makes it when it is
   * constructed, so a page can register before the map is drawn and the
   * registrations outlive a redraw. A mount given none makes its own, which
   * ends with it.
   *
   * @internal
   */
  readonly commands?: CommandRegistry;
}

/**
 * Draws a map in `element`, on the services `defaults` builds from what the
 * page gave, and returns the handle to move, change and remove it. A caller
 * that has defaults of its own for the ports builds its mount function over
 * this. The element needs a height in CSS. It is for `@mapcairn/sdk/browser`,
 * and not supported outside it.
 *
 * @throws MapCairnError for a call that cannot work.
 * @internal
 */
export function mountMapCairnWith(
  element: HTMLElement,
  options: MapCairnOptions,
  defaults: MapDefaults,
  slots: HostSlots = {},
): MapHandle {
  if (typeof document === "undefined") {
    throw new MapCairnError(
      "server",
      "A map needs a browser. Draw it from code that runs in the page, not on the server.",
    );
  }
  if (!(element instanceof HTMLElement)) {
    throw new MapCairnError(
      "invalid-option",
      'A map needs an element to be drawn in, for example document.getElementById("map").',
    );
  }
  if (element.hasAttribute(MARKER)) {
    throw new MapCairnError(
      "element-in-use",
      "This element already holds a map. Call destroy() on its handle first.",
    );
  }
  // Read with care: the options are not checked until the line after next.
  const provided = options?.services ?? {};
  const offered = defaults.offeredBy(provided);
  const valid = validateOptions(options, offered);
  defaults.checkProvided?.(provided);
  const declaredStandIns: ReadonlySet<keyof Services> =
    defaults.standIns?.(provided) ?? new Set();

  const listeners: Listeners = {
    viewChange: new Set(),
    click: new Set(),
    featureClick: new Set(),
    error: new Set(),
    noticeAction: new Set(),
  };
  function emit<K extends keyof MapHandleEvents>(
    type: K,
    event: MapHandleEvents[K],
  ): void {
    for (const listener of [...listeners[type]]) {
      listener(event);
    }
  }
  const asked = createAskedAdapter(() => defaults.adapterFactory(provided)());
  let layers: BuiltLayers;
  try {
    layers = buildLayers(options.layers, {
      layerSource: provided.layerSource,
      urlPlaceholders: asked.urlPlaceholders,
      offered: offered.layers,
      report: (problem) => emit("error", problem),
    });
  } catch (error) {
    asked.dispose();
    throw error;
  }

  let built: ReturnType<MapDefaults["buildServices"]>;
  try {
    built = defaults.buildServices({
      element,
      provided,
      basemaps: valid.basemaps,
      layers: valid.tools.has("layers") ? layers.catalog : emptyLayerCatalog,
      languages: valid.languages.catalog,
      theme: options.theme,
      language: valid.languages.initial,
    });
  } catch (error) {
    asked.dispose();
    layers.dispose();
    throw error;
  }
  const commands = slots.commands ?? createCommandRegistry();
  const bridge = createInterfaceBridge();
  const tap = createAdapterTap(valid.view);
  const controller = createMapController({
    services: built.services,
    basemaps: valid.basemaps,
    pageView: valid.view,
    pageBasemapId: valid.basemapId,
    center: () => tap.mountedAdapter()?.getView().center ?? null,
  });
  tap.rememberView(controller.initialView);
  const standIns: ReadonlySet<keyof Services> =
    built.services.search === undefined
      ? new Set([...declaredStandIns, "search"])
      : declaredStandIns;
  const services: SearchableServices = {
    ...built.services,
    search: built.services.search ?? NO_SEARCH,
    createMapAdapter: tap.wrap(() =>
      asked.next(built.services.createMapAdapter),
    ),
  };
  const messageStore = options.messageStore ?? createMessageStore(services);
  const sessions = createMountSessions({
    services,
    messageStore,
    label: valid.label,
    draw: {
      active: () => controller.getState().drawing,
      getAdapter: () => tap.mountedAdapter() ?? null,
      linkedShapes: () =>
        valid.tools.has("draw") ? controller.linkedShapes : undefined,
      linkState: controller.linkState,
    },
    layers: { initial: controller.linkedLayers },
  });
  const basemapAvailability = createBasemapAvailabilityStore();
  const ids = createIdFactory();
  const layersReader = createDataLayersReader(sessions.layers);
  // The element's registry outlives this mount, so the source goes with it.
  const stopSdkCommands = commands.register(
    "sdk",
    createSdkCommandSource({
      tools: valid.tools,
      controller,
      layers: () => layersReader.read(READ_LANGUAGE),
      basemaps: valid.basemaps,
      settings: services.settings,
      draw: sessions.draw,
      showBox: (bounds) => map.fitTo(bounds),
      locate: sessions.locate,
      announce: sessions.announce,
      messages: () => activeMessages(services, messageStore.getState()),
    }),
  );
  const letGo = () => {
    stopSdkCommands();
    basemapAvailability.dispose();
    sessions.dispose();
    controller.dispose();
    asked.dispose();
    layers.dispose();
    built.dispose();
    element.removeAttribute(MARKER);
  };

  const draw = () => {
    const adopterSetDirection = element.hasAttribute("dir");
    warnAboutLabels(element, valid.label);
    element.setAttribute(
      MARKER,
      valid.label === undefined ? "unlabeled" : "labeled",
    );
    const wire = () =>
      wireInterface({
        controller,
        bridge,
        sessions,
        canDraw: valid.tools.has("draw"),
        focusInside: () => element.contains(document.activeElement),
      });
    const map = createMountedMap({
      element,
      services,
      messageStore,
      basemapAvailability,
      ids,
      standIns,
      sessions,
      controller,
      basemaps: valid.basemaps,
      tools: valid.tools,
      hasLayers: layers.present,
      sheetServices: sheetServicesOf(services, standIns),
      label: valid.label,
      regionId: valid.regionId,
      mainLandmark: valid.mainLandmark,
      brand: slots.brand,
      content: options,
      readCommands: commands.commands,
      onNoticeAction: () => emit("noticeAction", { notice: "engine" }),
      onDrawn: wire,
      onViewChange: (view: ViewState) => {
        tap.rememberView(view);
        controller.viewChanged(view);
        emit("viewChange", view);
      },
      onClick: (position) => emit("click", position),
      onFeatureClick: (featureClick) => emit("featureClick", featureClick),
      onEngineError: (error: MapEngineError) => {
        // A no-op once the engine's own mount has settled `ready`.
        tap.fail(error);
        emit("error", error);
      },
    });
    const stopEscape = closeOnEscape(element, controller);
    const stopLanguage = keepContainerLanguage({
      element,
      services,
      messageStore,
      writeDirection: !adopterSetDirection,
    });
    return { map, stopEscape, stopLanguage };
  };
  /** Shows the theme before anything is drawn, so the page is never in the wrong one for a moment. */
  const drawShown = () => {
    const stopTheme = startTheme(services);
    try {
      return { ...draw(), stopTheme };
    } catch (error) {
      stopTheme();
      throw error;
    }
  };
  const drawOrLetGo = () => {
    try {
      return drawShown();
    } catch (error) {
      letGo();
      throw error;
    }
  };
  const { map, stopEscape, stopLanguage, stopTheme } = drawOrLetGo();
  const overlays = createHostOverlays(tap);
  let destroyed = false;
  /**
   * Runs `move` on the engine's adapter now, or once a map has drawn, which
   * may be on a fallback basemap or a later try; never when none does.
   */
  const whenDrawn = (move: (adapter: MapAdapter) => void) => {
    const adapter = tap.mountedAdapter();
    if (adapter) {
      move(adapter);
      return;
    }
    const stop = tap.onMounted((mounted) => {
      stop();
      move(mounted);
    });
  };

  return {
    ready: tap.ready,
    getView: () => tap.getView(),
    setView: (view, moveOptions) => {
      if (destroyed) {
        return;
      }
      assertPartialView(view, "view");
      whenDrawn((adapter) => adapter.setView(view, moveOptions));
    },
    showResult: (result) => {
      if (destroyed) {
        return;
      }
      assertShownResult(result);
      whenDrawn((adapter) => showResult(adapter, result));
    },
    update: (update) => {
      if (destroyed) {
        return;
      }
      if (update.basemap !== undefined) {
        assertBasemap(valid.basemaps, update.basemap);
      }
      if (update.theme !== undefined) {
        assertTheme(update.theme);
        services.settings.set({ theme: update.theme });
      }
      if (update.basemap !== undefined) {
        controller.setPageBasemap(update.basemap);
      }
    },
    chooseBasemap: (id) => {
      if (destroyed) {
        return;
      }
      assertBasemap(valid.basemaps, id);
      controller.chooseBasemap(id);
    },
    showMeasurement: (mode, points) => {
      if (destroyed) {
        return;
      }
      assertMeasurement(mode, points);
      bridge.showMeasurement(mode, points);
    },
    closeMeasurement: () => bridge.closeMeasurement(),
    layersState: bridge.layers,
    setLayerEnabled: (id, enabled) => {
      if (destroyed) {
        return;
      }
      assertLayerEnabled(enabled);
      bridge.setLayerEnabled(id, enabled);
    },
    refreshLayer: (id) => {
      assertLayerId(id);
      if (destroyed) {
        return;
      }
      bridge.refreshLayer(id);
    },
    setOverlay: (id, overlay) => {
      const geometries = validateOverlay(id, overlay);
      if (destroyed) {
        return;
      }
      overlays.set(id, geometries);
    },
    clearOverlay: (id) => {
      assertLayerId(id);
      if (destroyed) {
        return;
      }
      overlays.clear(id);
    },
    registerCommands: (source) => {
      if (destroyed) {
        return () => {};
      }
      return commands.register("host", source);
    },
    openCommandPalette: () => {
      if (!destroyed) {
        map.openCommandPalette();
      }
    },
    on: (type, listener) => {
      if (destroyed) {
        return () => {};
      }
      const set = listeners[type] as Set<typeof listener>;
      set.add(listener);
      return () => {
        set.delete(listener);
      };
    },
    destroy: () => {
      if (destroyed) {
        return;
      }
      destroyed = true;
      overlays.release();
      stopEscape();
      map.destroy();
      stopTheme();
      stopLanguage();
      bridge.release();
      letGo();
      tap.release();
      for (const set of Object.values(listeners)) {
        set.clear();
      }
      element.replaceChildren();
    },
  };
}
