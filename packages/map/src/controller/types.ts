// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  BasemapCatalogue,
  BasemapDefinition,
  LatLng,
  LayersUrlState,
  Message,
  Services,
  SheetDetent,
  ViewState,
} from "@mapcairn/core";
import type { FocusReturn } from "./focusReturn";
import type { SurfacesView } from "./surfaces";

/** What a map's controller is built over. */
export interface MapControllerOptions {
  /** The ports it reads and writes: the address, the settings and the theme. */
  readonly services: Pick<Services, "url" | "settings" | "theme">;
  /** The basemaps the map offers. */
  readonly basemaps: BasemapCatalogue;
  /** The view the page wrote, or the default when it wrote none. */
  readonly pageView: ViewState;
  /** The id of the basemap the page wrote, or null when it wrote none. */
  readonly pageBasemapId: string | null;
  /** Where the live map is centred, or null while there is none. */
  readonly centre: () => LatLng | null;
}

/** The measurement the controller starts, adds to and ends. */
export interface Measurement {
  readonly addPoint: (point: LatLng) => void;
  readonly clear: () => void;
}

/**
 * What the interface that draws a controller's state lends it: the map's
 * announcer, and the measurement it holds.
 */
export interface MapReader {
  readonly announce: (message: Message) => void;
  readonly measurement: Measurement;
}

/** What a controller's readers draw from. */
export interface MapControllerState extends SurfacesView {
  /** The dropped pin, or null. */
  readonly pin: LatLng | null;
  /** Increases each time a dropped pin opens its place in the sheet. */
  readonly pinFocusRequest: number;
  /** The basemap to draw, which the picker shows as chosen. */
  readonly basemapId: string;
}

/**
 * One map's behaviour, in no framework: which surface is open, the pin,
 * measuring, where focus returns, the basemap choice, the shared link and the
 * saved view. A reader draws {@link MapController.getState}, subscribes to its
 * changes and calls the rest. No method uses `this`, so each can be passed on
 * as it is. It touches no document: the reader moves focus.
 */
export interface MapController {
  /** Where the map starts: the shared link, then the saved view, then the page's. */
  readonly initialView: ViewState;
  /** The data layers the shared link names, if it names any. */
  readonly linkedLayers: LayersUrlState | undefined;
  /** The current state. The same object is returned until something changes. */
  readonly getState: () => MapControllerState;
  /** Calls the listener after each change, never from inside `subscribe`. Returns the function that unsubscribes. */
  readonly subscribe: (listener: () => void) => () => void;
  /** Lends the reader's announcer and measurement. Returns the function that takes them back. */
  readonly connect: (reader: MapReader) => () => void;

  /** Opens Map options, closes it when it is open, or switches to it from Settings. */
  readonly toggleMapOptions: () => void;
  /** Opens Settings, closes it when it is open, or switches to it from Map options. */
  readonly toggleSettings: () => void;
  /** Closes the open surface because the person asked to, so focus returns to its opener. */
  readonly closeSheet: () => void;
  /** The Escape key: closes the open surface, with focus to return. */
  readonly escape: () => void;
  readonly setDetent: (detent: SheetDetent) => void;
  readonly setSheetModal: (modal: boolean) => void;
  readonly searchFocused: () => void;
  readonly searchBlurred: () => void;
  /**
   * Where to move focus after an explicit close, once the surface has closed,
   * or undefined when focus should stay. It answers once for each close.
   */
  readonly takeFocusReturn: () => FocusReturn | undefined;

  readonly dropPin: (position: LatLng) => void;
  readonly dropPinAtCentre: () => void;
  readonly clearPin: () => void;

  readonly toggleMeasure: () => void;
  readonly finishMeasure: () => void;
  readonly addPointAtCentre: () => void;
  /** A click or tap on the map, which adds a point while measuring. */
  readonly mapClick: (position: LatLng) => void;

  /** The person picked a basemap. It is saved once the map has loaded it. */
  readonly chooseBasemap: (id: string) => void;
  /** The map loaded a change of basemap. */
  readonly basemapApplied: (basemap: BasemapDefinition) => void;
  /** The page changed the basemap, which wins until the person picks one. Nothing is saved. */
  readonly setPageBasemap: (id: string) => void;

  /** The map stopped moving: writes the link, and saves the view after a quiet spell. */
  readonly viewChanged: (view: ViewState) => void;
  /** The data layers that are on. The first report only records them. */
  readonly layersChanged: (layers: LayersUrlState) => void;

  /** Saves a view still waiting to be saved and lets go of the services. */
  readonly dispose: () => void;
}
