// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createMessageStore,
  emptyLayerCatalogue,
  type MapAdapter,
  type MapEngineError,
  type Services,
  type ViewState,
} from "@mapcairn/core";
import { createRoot } from "react-dom/client";
import { createMapController } from "../controller/createMapController";
import { createIdFactory } from "../ids/idFactory";
import { createBasemapAvailabilityStore } from "../services/basemapAvailabilityStore";
import { MountedServicesProvider } from "../services/MountedServicesProvider";
import { StandInsContext } from "../services/standIns";
import { startTheme } from "../services/startTheme";
import { LiveRegions } from "../ui";
import { createAdapterTap } from "./adapterTap";
import { closeOnEscape } from "./closeOnEscape";
import { keepContainerLanguage } from "./containerLanguage";
import type { MapDefaults } from "./defaults";
import { createInterfaceBridge } from "./interfaceBridge";
import { wireInterface } from "./interfaceWiring";
import { buildLayers } from "./layers";
import { MountedMap } from "./MountedMap";
import { MountMapError } from "./MountMapError";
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

/** The attribute that marks an element that holds a map, and says whether the map has a label. */
const MARKER = "data-mapcairn";

type Listeners = {
  [K in keyof MapHandleEvents]: Set<(event: MapHandleEvents[K]) => void>;
};

function warnAboutLabels(
  element: HTMLElement,
  label: string | undefined,
): void {
  if (
    label === undefined &&
    document.querySelector(`[${MARKER}="unlabelled"]`) !== null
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
}

/**
 * Draws a map in `element`, on the services `defaults` builds from what the
 * page gave, and returns the handle to move, change and remove it. A caller
 * that has defaults of its own for the ports builds its mount function over
 * this. The element needs a height in CSS. It is for `@mapcairn/sdk/browser`,
 * and not supported outside it.
 *
 * @throws MountMapError for a call that cannot work.
 * @internal
 */
export function mountMapCairn(
  element: HTMLElement,
  options: MapCairnOptions,
  defaults: MapDefaults,
  slots: HostSlots = {},
): MapHandle {
  if (typeof document === "undefined") {
    throw new MountMapError(
      "server",
      "A map needs a browser. Draw it from code that runs in the page, not on the server.",
    );
  }
  if (!(element instanceof HTMLElement)) {
    throw new MountMapError(
      "invalid-option",
      'A map needs an element to be drawn in, for example document.getElementById("map").',
    );
  }
  if (element.hasAttribute(MARKER)) {
    throw new MountMapError(
      "element-in-use",
      "This element already holds a map. Call destroy() on its handle first.",
    );
  }
  // Read with care: the options are not checked until the line after next.
  const provided = options?.services ?? {};
  const offered = defaults.offeredBy(provided);
  const valid = validateOptions(options, offered);
  defaults.checkProvided?.(provided);
  const standIns: ReadonlySet<keyof Services> =
    defaults.standIns?.(provided) ?? new Set();

  const listeners: Listeners = {
    viewchange: new Set(),
    click: new Set(),
    featuretap: new Set(),
    error: new Set(),
    noticeaction: new Set(),
  };
  function emit<K extends keyof MapHandleEvents>(
    type: K,
    event: MapHandleEvents[K],
  ): void {
    for (const listener of [...listeners[type]]) {
      listener(event);
    }
  }
  const layers = buildLayers(options.layers, {
    layerSource: provided.layerSource,
    offered: offered.layers,
    report: (problem) => emit("error", problem),
  });

  const built = defaults.buildServices({
    element,
    provided,
    basemaps: valid.basemaps,
    layers: valid.tools.has("map-options")
      ? layers.catalogue
      : emptyLayerCatalogue,
    languages: valid.languages.catalogue,
    theme: options.theme,
    language: valid.languages.initial,
  });
  const bridge = createInterfaceBridge();
  const tap = createAdapterTap(valid.view);
  const controller = createMapController({
    services: built.services,
    basemaps: valid.basemaps,
    pageView: valid.view,
    pageBasemapId: valid.basemapId,
    centre: () => tap.mountedAdapter()?.getView().center ?? null,
    tour: options.tour,
  });
  tap.rememberView(controller.initialView);
  const services = {
    ...built.services,
    createMapAdapter: tap.wrap(built.services.createMapAdapter),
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
    },
    layers: { initial: controller.linkedLayers },
  });
  const basemapAvailability = createBasemapAvailabilityStore();
  const ids = createIdFactory();
  const letGo = () => {
    basemapAvailability.dispose();
    sessions.dispose();
    controller.dispose();
    layers.dispose();
    built.dispose();
    element.removeAttribute(MARKER);
  };

  const draw = () => {
    const adopterSetDirection = element.hasAttribute("dir");
    warnAboutLabels(element, valid.label);
    element.setAttribute(
      MARKER,
      valid.label === undefined ? "unlabelled" : "labelled",
    );
    const wire = () =>
      wireInterface({
        controller,
        bridge,
        sessions,
        canMeasure: valid.tools.has("measure"),
      });
    const root = createRoot(element);
    root.render(
      <MountedServicesProvider
        services={services}
        ids={ids}
        messageStore={messageStore}
        basemapAvailability={basemapAvailability}
      >
        <StandInsContext.Provider value={standIns}>
          <LiveRegions live={sessions.live} announce={sessions.announce}>
            <MountedMap
              controller={controller}
              sessions={sessions}
              basemaps={valid.basemaps}
              tools={valid.tools}
              hasLayers={layers.present}
              sheetServices={sheetServicesOf(services, standIns)}
              label={valid.label}
              regionId={valid.regionId}
              mainLandmark={valid.mainLandmark}
              brand={slots.brand}
              content={options}
              onNoticeAction={() => emit("noticeaction", { notice: "engine" })}
              onDrawn={wire}
              onViewChange={(view: ViewState) => {
                tap.rememberView(view);
                controller.viewChanged(view);
                emit("viewchange", view);
              }}
              onClick={(position) => emit("click", position)}
              onFeatureTap={(featureTap) => emit("featuretap", featureTap)}
              onEngineError={(error: MapEngineError) => {
                // A no-op once the engine's own mount has settled `ready`.
                tap.fail(error);
                emit("error", error);
              }}
            />
          </LiveRegions>
        </StandInsContext.Provider>
      </MountedServicesProvider>,
    );
    // After `createRoot`, which listens on the same element, so a control
    // that used Escape itself has already said so.
    const stopEscape = closeOnEscape(element, controller);
    const stopLanguage = keepContainerLanguage({
      element,
      services,
      messageStore,
      writeDirection: !adopterSetDirection,
    });
    return { root, stopEscape, stopLanguage };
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
  const { root, stopEscape, stopLanguage, stopTheme } = drawOrLetGo();
  let destroyed = false;
  /** Runs `move` on the engine's adapter now, or once the map has drawn; never when it cannot. */
  const whenDrawn = (move: (adapter: MapAdapter) => void) => {
    const run = () => {
      const adapter = tap.mountedAdapter();
      if (adapter) {
        move(adapter);
      }
    };
    if (tap.mountedAdapter() === undefined) {
      void tap.ready.then(run, () => {});
      return;
    }
    run();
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
      }
      if (update.theme !== undefined) {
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
    layersState: bridge.layers,
    setLayerEnabled: (id, enabled) => {
      if (destroyed) {
        return;
      }
      assertLayerEnabled(enabled);
      bridge.setLayerEnabled(id, enabled);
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
      stopEscape();
      root.unmount();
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
