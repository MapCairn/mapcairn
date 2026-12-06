// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  BasemapCatalogue,
  BasemapDefinition,
  DefinitionText,
  LatLng,
  LayersUrlState,
  MapClickEvent,
  MapEngineError,
  MapEngineErrorReason,
  Message,
  PixelPoint,
  Services,
  SheetDetent,
  TourState,
  TourStep,
  ViewState,
} from "@mapcairn/core";
import type { FocusReturn } from "./focusReturn";
import type { SearchRequest } from "./searchRequest";
import type { SurfacesView } from "./surfaces";

/** What a map's controller is built over. */
export interface MapControllerOptions {
  /** The ports it reads and writes: the address, the settings, the theme and the connection signal. */
  readonly services: Pick<
    Services,
    "url" | "settings" | "theme" | "preferences"
  >;
  /** The basemaps the map offers. */
  readonly basemaps: BasemapCatalogue;
  /** The view the page wrote, or the default when it wrote none. */
  readonly pageView: ViewState;
  /** The id of the basemap the page wrote, or null when it wrote none. */
  readonly pageBasemapId: string | null;
  /** Where the live map is centred, or null while there is none. */
  readonly centre: () => LatLng | null;
  /** The first-visit tour. None when left out: the controller then has no tour. */
  readonly tour?: TourOptions;
}

/** What the connection notice says: the device went offline, or is back online. */
export type ConnectionNoticeKind = "offline" | "online";

/**
 * A status banner that shows in the bottom centre: the notice for a map that
 * cannot run, the error for a failed Locate me, the connection notice, the
 * message about a basemap, or the tile error.
 */
export type BannerKind =
  | "engine"
  | "locate"
  | "connection"
  | "basemap"
  | "tile";

/** What the engine notice says: the map could not start, or it stopped working. */
export type EngineNoticeKind = "failed" | "stopped";

/** The status banners the controller decides, for the interface that draws them. */
export interface BannersView {
  /**
   * The engine notice to show, or null. A reload might fix it, so it is for a
   * map that failed to load or stopped; no WebGL, a failed interface load and a
   * failed image export are said elsewhere.
   */
  readonly engine: EngineNoticeKind | null;
  /** The connection notice to show, or null when there is none. */
  readonly connection: ConnectionNoticeKind | null;
  /** The tile error is to be shown: one is reported, it is not dismissed and no connection notice says the same. */
  readonly tileError: boolean;
}

/** The steps and version of a map's first-visit tour. */
export interface TourOptions {
  /** The steps to take, in order. */
  readonly steps: readonly TourStep[];
  /** The tour's version, stored in `Settings.tourSeen` once answered. */
  readonly version: number;
}

/** Where the first-visit tour is, for the card that shows it. */
export interface TourView {
  /** `off`, `welcome`, `running` or `ended`. */
  readonly state: TourState;
  /** The current step while running, else null. */
  readonly step: TourStep | null;
  /** Grows each time the card's heading should take focus. */
  readonly focusRequest: number;
}

/** The drawing the controller passes clicks to and drops an unfinished shape of. */
export interface Drawing {
  readonly onMapClick: (event: Pick<MapClickEvent, "latlng" | "point">) => void;
  /**
   * Selects the finished shape whose outline is at a pixel of the map, and says
   * whether there was one. It works whether or not the tool is open.
   */
  readonly selectAt: (point: PixelPoint) => boolean;
  readonly discardDraft: () => void;
}

/** The directions the controller adds a stop to. */
export interface DirectionsStops {
  readonly addStop: (position: LatLng) => void;
}

/** What a lookup of the raster layers at a place came to. */
export interface LookUpOutcome {
  /** How many layers were asked: none when no layer answers a tap. */
  readonly asked: number;
  /** How many features they found. */
  readonly found: number;
}

/**
 * What the controller asks of the layers and the map to find what is at a
 * place. The interface that reads the controller holds the layers, so it opens
 * the card or the list and says what was found; the controller decides when.
 */
export interface Identification {
  /** How many features of the layers are drawn at a pixel of the map. */
  readonly drawnAt: (point: PixelPoint) => number;
  /**
   * Opens the card or the list of the features drawn at the centre of the map,
   * and returns how many there were.
   */
  readonly openDrawnAtCentre: () => number;
  /**
   * Asks the raster layers what is at a place and opens what they find.
   * Resolves with null when a later lookup or a cancel replaced this one.
   */
  readonly lookUp: (place: LatLng) => Promise<LookUpOutcome | null>;
  /** Ends a lookup in flight, and returns whether there was one. */
  readonly cancel: () => boolean;
}

/**
 * What the interface that draws a controller's state lends it: the map's
 * announcer, and the drawing, directions and lookups it holds.
 */
export interface MapReader {
  /** Says a message. `keep` keeps a later message from replacing it. */
  readonly announce: (
    message: Message,
    options?: { readonly keep?: boolean },
  ) => void;
  readonly drawing: Drawing;
  readonly directions: DirectionsStops;
  readonly identification: Identification;
  /** The place in the middle of what the sheet or side panel leaves free of the map, or null while that is not known. */
  readonly freeCentre: () => LatLng | null;
}

/** A basemap that could not be drawn, until the person goes back. */
export interface BasemapFailureView {
  /** The id of the basemap that could not be drawn. */
  readonly id: string;
  /** Its name, as its definition writes it. */
  readonly name: DefinitionText;
  /** Every tile of it failed, so its provider is down, and the map left it. */
  readonly unavailable: boolean;
  /** There was no other basemap to draw, so the map stays on it. */
  readonly stayed: boolean;
}

/** What a controller's readers draw from. */
export interface MapControllerState extends SurfacesView {
  /** The dropped pin, or null. */
  readonly pin: LatLng | null;
  /** Increases each time a dropped pin opens its place in the sheet. */
  readonly pinFocusRequest: number;
  /** The basemap to draw: the one asked for, or the one the map kept after a failure. */
  readonly basemapId: string;
  /** The basemap the picker shows as chosen. It is the failed one until the person goes back. */
  readonly chosenBasemapId: string;
  /** The basemap that could not be drawn, or null. */
  readonly basemapFailure: BasemapFailureView | null;
  /** A tool that takes the map's taps is open, so a tap on a layer does nothing. */
  readonly takesTaps: boolean;
  /** The first-visit tour. Off for a map with none. */
  readonly tour: TourView;
  /** What the search box is asked to search for, until it takes it, or null. */
  readonly searchRequest: SearchRequest | null;
  /** The status banners the controller decides. */
  readonly banners: BannersView;
  /**
   * The one status banner to show now, or null: the most recently raised of
   * those that have something to say, so a stale one never hides a current
   * one. When it goes, the next most recent shows.
   */
  readonly banner: BannerKind | null;
}

/**
 * One map's behaviour, in no framework: which surface is open, the pin,
 * drawing, directions, what a click on the map and the I key mean,
 * where focus returns, the basemap choice, the shared link and the saved view.
 * A reader draws {@link MapController.getState}, subscribes to its
 * changes and calls the rest. No method uses `this`, so each can be passed on
 * as it is. It touches no document: the reader moves focus.
 */
export interface MapController {
  /** Where the map starts: the shared link, then the saved view, then the page's. */
  readonly initialView: ViewState;
  /** The data layers the shared link names, if it names any. */
  readonly linkedLayers: LayersUrlState | undefined;
  /** The drawn shapes the shared link carries, if it carries any. */
  readonly linkedShapes: string | undefined;
  /** The current state. The same object is returned until something changes. */
  readonly getState: () => MapControllerState;
  /** Calls the listener after each change, never from inside `subscribe`. Returns the function that unsubscribes. */
  readonly subscribe: (listener: () => void) => () => void;
  /** Lends the reader's announcer and tools. Returns the function that takes them back. */
  readonly connect: (reader: MapReader) => () => void;

  /** Opens the Layers panel, closes it when it is open, or switches to it from Settings. */
  readonly toggleMapOptions: () => void;
  /** Opens Settings, closes it when it is open, or switches to it from the Layers panel. */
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
   * Asks the search box to search for `text`, as if the person had typed it
   * there and pressed Enter: it opens the search surface in place of a sheet,
   * as focusing the box does (drawing stays open), and holds the request in
   * {@link MapControllerState.searchRequest} until the box takes it. The box,
   * not the controller, takes focus, sets its text and submits, so the search
   * follows the box's own rules. The text is held in memory only: it is not
   * written to the link, the settings or the saved view.
   */
  readonly searchFor: (text: string) => void;
  /** The box has taken the request with this id. A newer request is left waiting. */
  readonly searchTaken: (id: number) => void;
  /**
   * Where to move focus after an explicit close, once the surface has closed,
   * or undefined when focus should stay. It answers once for each close.
   */
  readonly takeFocusReturn: () => FocusReturn | undefined;

  readonly dropPin: (position: LatLng) => void;
  readonly dropPinAtCentre: () => void;
  /**
   * Puts the pin at a place the person chose, such as a search result, so the
   * map shows what was found. Unlike `dropPin` it opens nothing, moves no focus
   * and says nothing, because the choice was already announced.
   */
  readonly markPlace: (position: LatLng) => void;
  readonly clearPin: () => void;
  /** Shows the card of the pin on the map in place of the panel's content. Does nothing without a pin. */
  readonly showPin: () => void;
  /** Goes back from the pin card to the panel, at its Pin section. */
  readonly leavePin: () => void;

  readonly toggleDraw: () => void;
  /** Opens the draw tool, or leaves it open when it is. */
  readonly openDraw: () => void;
  /** Closes the draw tool, dropping a shape that was not finished. */
  readonly finishDraw: () => void;
  /** Opens the sheet on the Shapes section, over the drawing. */
  readonly openShapes: () => void;
  /** Opens the directions panel, or closes it when it is open. */
  readonly toggleDirections: () => void;

  /**
   * A click or tap on the map. The open tool takes it. With no panel open, a
   * tap on a finished drawn shape selects it and opens Draw on it, before any
   * layer feature under it is asked about. With a panel open (Layers,
   * Settings, search, a pin's card), or on no shape, it asks the raster layers
   * what is at the place, unless a drawn feature is there, which opens its own
   * card through {@link MapController.featureTapped}.
   */
  readonly mapClick: (event: MapClickEvent) => void;
  /** A press held on the map: ends a lookup in flight and drops the pin. */
  readonly longPress: (position: LatLng) => void;
  /**
   * The I key: opens what is drawn at the centre of the map, else asks the raster
   * layers there, and says so when nothing is there to ask.
   */
  readonly identifyAtCentre: () => void;
  /** A tap on a drawn feature chose its card: opens the sheet on the Layers section. */
  readonly featureTapped: () => void;
  /** Brings the sheet to the detent that shows the card and the map together. */
  readonly revealMap: () => void;

  /** The person picked a basemap. It is saved once the map has loaded it. */
  readonly chooseBasemap: (id: string) => void;
  /** The map loaded a change of basemap. */
  readonly basemapApplied: (basemap: BasemapDefinition) => void;
  /** The page changed the basemap, which wins until the person picks one. Nothing is saved. */
  readonly setPageBasemap: (id: string) => void;
  /**
   * A swap to `failed` could not load, and the map kept `kept`. Nothing is
   * saved. The picker keeps showing `failed` until {@link MapController.goBackBasemap}.
   */
  readonly basemapFailed: (
    error: unknown,
    failed: BasemapDefinition,
    kept: BasemapDefinition,
  ) => void;
  /**
   * The map could not start. When it could not load a basemap other than the
   * theme's default, it draws the default instead; any other error is not
   * about the basemap.
   */
  readonly engineFailed: (
    error: MapEngineError,
    failed: BasemapDefinition,
  ) => void;
  /**
   * Every tile of `which` failed. `unavailable` holds the basemaps the page
   * knows are down, which the map does not go back to. A basemap the person
   * chose in this visit is not kept: the choice saved before it comes back.
   * While the browser says the device is offline the connection is the cause,
   * so the report is ignored and this returns false; the page then does not
   * mark the basemap as down either.
   */
  readonly basemapUnavailable: (
    which: BasemapDefinition,
    unavailable: ReadonlySet<string>,
  ) => boolean;
  /**
   * Drops the failure, so the picker shows what is saved again. After a failed
   * start, or a basemap that is down, the basemap the map kept is saved
   * instead, unless it is the one already shown.
   */
  readonly goBackBasemap: () => void;

  /** The map stopped moving: writes the link, and saves the view after a quiet spell. */
  readonly viewChanged: (view: ViewState) => void;
  /**
   * The data layers that are on. The first report only records them for the
   * link; the tour counts them from the first.
   */
  readonly layersChanged: (layers: LayersUrlState) => void;

  /** The person takes the tour from its welcome card: starts the first step and asks for focus. */
  readonly takeTour: () => void;
  /** Help starts the tour: closes the open surface, starts the first step and asks for focus. */
  readonly startTour: () => void;
  /** Goes to the next step, or to the ending after the last. */
  readonly nextTourStep: () => void;
  /** Ends the tour from the welcome card or any step, and says so. */
  readonly skipTour: () => void;
  /** Closes the ending card. */
  readonly closeTour: () => void;

  /** Hides the connection notice. The next change of connection shows a new one. */
  readonly dismissConnectionNotice: () => void;
  /** The map says whether a tile could not load. */
  readonly tileErrorChanged: (failed: boolean) => void;
  /** Hides the tile error until the next failure. */
  readonly dismissTileError: () => void;
  /** The locate session says whether Locate me has failed, so its error is shown until it is dismissed there. */
  readonly locateErrorChanged: (failed: boolean) => void;
  /** The map says why it cannot run, or null when it can. */
  readonly engineErrorChanged: (reason: MapEngineErrorReason | null) => void;
  /** Hides the engine notice until the next failure. */
  readonly dismissEngineError: () => void;

  /** Saves a view still waiting to be saved and lets go of the services. */
  readonly dispose: () => void;
}
