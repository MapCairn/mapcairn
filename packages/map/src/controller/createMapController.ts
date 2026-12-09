// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { blurSearch, openSearch, resolveTheme } from "@mapcairn/core";
import { createBanners } from "./banners";
import { createBasemapChoice } from "./basemapChoice";
import { createDrawing } from "./drawing";
import { createIdentifying } from "./identifying";
import { createLinkAndSavedView } from "./linkAndSavedView";
import { createMapTaps } from "./mapTaps";
import { createPin } from "./pin";
import { createReaderLink } from "./readerLink";
import { createSearchRequests } from "./searchRequest";
import { createStore } from "./store";
import { createSurfaces } from "./surfaces";
import type {
  MapController,
  MapControllerOptions,
  MapControllerState,
} from "./types";

/**
 * Builds one map's {@link MapController}. It reads the shared link and the
 * saved choices once for where to start, writing nothing, and follows the
 * settings and the theme until it is disposed. Each map has its own.
 */
export function createMapController({
  services,
  basemaps,
  pageView,
  pageBasemapId,
  centre,
}: MapControllerOptions): MapController {
  const { url, settings, theme, preferences } = services;
  const link = url.read();
  const initialView = link.view ?? settings.get().lastView ?? pageView;

  const surfaces = createSurfaces();
  const readerLink = createReaderLink();
  const pin = createPin(surfaces, readerLink.reader.announce);
  const drawing = createDrawing(surfaces, readerLink.reader.drawing);
  const taps = createMapTaps(readerLink.reader);
  const identifying = createIdentifying({
    surfaces,
    reader: readerLink.reader,
    takesTaps: () => taps.takes(surfaces.current().surface),
    centre,
    changed: () => sync(),
  });
  const choice = createBasemapChoice({
    basemaps,
    settings,
    theme: () => resolveTheme(settings.get().theme, theme.getSystemTheme()),
    linked: link.basemapId,
    page: pageBasemapId,
  });
  const saved = createLinkAndSavedView({
    url,
    settings,
    view: initialView,
    basemapId: choice.settled(),
    layers: link.layers,
  });
  const searchRequests = createSearchRequests();
  const banners = createBanners({ preferences, changed: () => sync() });
  const store = createStore(
    (): MapControllerState => ({
      ...surfaces.view(),
      ...pin.view(),
      basemapId: choice.current(),
      chosenBasemapId: choice.shown(),
      basemapFailure: choice.failureView(),
      takesTaps: taps.takes(surfaces.current().surface),
      searchRequest: searchRequests.current(),
      banners: banners.view(),
      banner: banners.leading(),
    }),
  );

  let shownSurface = surfaces.current().surface;
  /** Brings everything in step after a change, here or in the services. */
  const sync = (): void => {
    // Leaving the plain map abandons a lookup in flight.
    const { surface } = surfaces.current();
    if (surface !== shownSurface) {
      shownSurface = surface;
      identifying.cancel();
    }
    drawing.discardIfLeft();
    choice.followTheme();
    banners.basemapFailureChanged(choice.failureView() !== null);
    saved.basemapShown(choice.settled());
    store.refresh();
  };
  const andSync =
    <Arguments extends unknown[]>(change: (...given: Arguments) => void) =>
    (...given: Arguments): void => {
      change(...given);
      sync();
    };
  const focusSearch = (): void => {
    // Drawing stays open under the search, so its shape is not lost.
    if (!drawing.isOpen()) {
      surfaces.dispatch(openSearch());
    }
  };
  const releases = [settings.subscribe(sync), theme.subscribe(sync)];

  return {
    initialView,
    linkedLayers: link.layers,
    linkedShapes: link.shapes,
    getState: store.getState,
    subscribe: store.subscribe,
    connect: readerLink.connect,

    toggleMapOptions: andSync(() => surfaces.toggleMapOptions("layers")),
    toggleSettings: andSync(surfaces.toggleSettings),
    closeSheet: andSync(() => surfaces.closeExplicitly()),
    // Escape ends a lookup in flight first, and only then closes a surface.
    escape: () => {
      if (identifying.cancel()) {
        return;
      }
      // With nothing open, Escape takes the pin off the map.
      if (surfaces.current().surface === "none" && pin.placed()) {
        andSync(pin.clear)();
        return;
      }
      andSync(surfaces.escape)();
    },
    setDetent: andSync(surfaces.setDetent),
    setSheetModal: andSync(surfaces.setModal),
    searchFocused: andSync(focusSearch),
    searchBlurred: andSync(() => surfaces.dispatch(blurSearch())),
    // The search surface opens at once, so a sheet that made the box inert
    // gives way before the box is asked to take focus.
    searchFor: andSync((text: string) => {
      searchRequests.ask(text);
      focusSearch();
    }),
    searchTaken: andSync(searchRequests.take),
    takeFocusReturn: surfaces.takeFocusReturn,

    dropPin: andSync(pin.drop),
    // Under a sheet or side panel, "the centre" is the middle of what it
    // leaves free, never the hidden centre.
    dropPinAtCentre: andSync(() => {
      const covered = surfaces.view().sheetOpen;
      const at = (covered ? readerLink.reader.freeCentre() : null) ?? centre();
      if (at !== null) {
        pin.drop(at);
      }
    }),
    markPlace: andSync(pin.place),
    clearPin: andSync(pin.clear),
    showPin: andSync(pin.show),
    leavePin: andSync(surfaces.leavePin),

    toggleDraw: andSync(drawing.toggle),
    openDraw: andSync(drawing.open),
    finishDraw: andSync(drawing.finish),
    closeDraw: andSync(drawing.close),
    closeDrawQuietly: andSync(drawing.closeQuietly),
    openShapes: andSync(drawing.openShapes),
    toggleDirections: andSync(surfaces.toggleDirections),

    mapClick: (event) => {
      const { surface } = surfaces.current();
      if (taps.takes(surface)) {
        taps.tap(surface, event);
      } else if (
        surface === "none" &&
        readerLink.reader.drawing.selectAt(event.point)
      ) {
        // With no panel open, a tap on a drawn shape edits it: Draw opens on
        // the shape. A panel that is open keeps the tap, so it is never
        // replaced by a tap meant for the map.
        andSync(drawing.open)();
      } else {
        identifying.tap(event);
      }
    },
    longPress: (position) => {
      identifying.cancel();
      andSync(pin.drop)(position);
    },
    identifyAtCentre: () => void identifying.atCentre(),
    featureTapped: identifying.openFeature,
    revealMap: identifying.revealMap,

    chooseBasemap: andSync(choice.choose),
    basemapApplied: andSync(choice.applied),
    setPageBasemap: andSync(choice.setByPage),
    basemapFailed: (_error, failed, kept) => {
      andSync(choice.failed)(failed, kept);
    },
    engineFailed: (error, failed) => {
      if (error.reason === "load-failed") {
        andSync(choice.startFailed)(failed);
      }
    },
    basemapUnavailable: (which, down) => {
      // Offline, every tile fails: the connection is the cause, not the
      // provider, so nothing is marked down and the map stays as it is.
      if (banners.offline()) {
        return false;
      }
      andSync(choice.unavailable)(which, down);
      return true;
    },
    goBackBasemap: andSync(choice.goBack),

    viewChanged: saved.viewChanged,
    layersChanged: (layers) => {
      saved.layersChanged(layers);
      sync();
    },

    dismissConnectionNotice: andSync(banners.dismissConnection),
    tileErrorChanged: andSync(banners.tileErrorChanged),
    dismissTileError: andSync(banners.dismissTileError),
    locateErrorChanged: andSync(banners.locateErrorChanged),
    engineErrorChanged: andSync(banners.engineErrorChanged),
    dismissEngineError: andSync(banners.dismissEngineError),

    dispose: () => {
      for (const release of releases.splice(0)) {
        release();
      }
      saved.dispose();
      banners.dispose();
    },
  };
}
