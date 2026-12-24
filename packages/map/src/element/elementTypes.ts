// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  BasemapDefinition,
  LatLng,
  MapCommandSource,
  MapEngineError,
  MapFeatureClick,
  MessageStore,
  SearchResult,
  Services,
  ThemeChoice,
  ViewState,
} from "@mapcairn/core";
import type { MapCairnError } from "./MapCairnError";
import type { MeasureMode } from "./measureMode";
import type { HostSlots } from "./mount";
import type { MapLayersState, MapStore } from "./stores";
import type { MapTool } from "./tools";
import type {
  MapCairnLanguage,
  MapCairnOptions,
  MapHandle,
  MapOverlay,
  NoticeAction,
} from "./types";

/**
 * The events a `<mapcairn-map>` sends, by name. Each is a `CustomEvent` that
 * bubbles, with what happened in `detail`. They carry
 * a prefix because a bare `click` is the browser's own.
 */
export interface MapCairnMapEventMap {
  /** The map stopped moving: `detail` is the view it now shows. */
  "mapcairn-view-change": CustomEvent<ViewState>;
  /** The map was clicked or tapped: `detail` is the position. */
  "mapcairn-click": CustomEvent<LatLng>;
  /** A point, shape or line of a layer was tapped. */
  "mapcairn-feature-click": CustomEvent<MapFeatureClick>;
  /**
   * Something went wrong: `detail` is a `MapCairnError` when the map could not
   * be drawn from what the element was given, and a `MapEngineError` when the
   * engine failed.
   */
  "mapcairn-error": CustomEvent<MapEngineError | MapCairnError>;
  /** Sent once for each map, when `map.ready` resolves. No `detail`. A map whose first start failed sends none, and a map that recovers later does not send it. */
  "mapcairn-ready": CustomEvent<null>;
  /**
   * The button of a notice the page worded was pressed: `detail.notice` names
   * it. Sent only for the action of `engineNotice`, and what it does, such as
   * reloading the page, is the page's to decide. `detail.notice` is a text, and
   * `"engine"` is the one known today, so a listener needs a default for
   * another.
   */
  "mapcairn-notice-action": CustomEvent<NoticeAction>;
}

/**
 * The `<mapcairn-map>` element as `defineMapCairnElement` defines it. It draws
 * nothing until `services` is set. Attributes set the starting view, `basemap`
 * and `theme`, and the properties take what an attribute cannot hold. The
 * `basemap`, `theme`, `label`, `language` and `tools` properties reflect to
 * their attributes, and read what the page set, not what a person chose in
 * Layers or Settings, unlike `view`. Give the element a height in CSS.
 *
 * `latitude`, `longitude`, `zoom`, `bearing`, `basemap` and `theme` change a
 * map that is showing. `label`, `language`, `tools`, `region-id` and
 * `main-landmark`, and each of `services`, `messageStore`, `basemaps`, `layers`, `languages`,
 * `regionId`, `mainLandmark`, `notes`, `privacyHref`, `about`, `creditsLink`
 * and `engineNotice`, draw the map again when they change,
 * which resets what the map alone holds, such as a measurement and the pin. A
 * view or a `basemap` written in the same tick applies to the new map, and so
 * does a view written before that the map has not reached yet. For the
 * rest it reads the link and the saved choices in `services` again, so a `url`
 * of your own whose `read` does not give what was last written, because it
 * delays its writes, can start it on an older view and basemap, even over an
 * earlier change by the page. A new object with the
 * same data is not a change, but keep objects the same from one render to the
 * next where you can. A property set to `null` is one set to `undefined`: none.
 * Load the element before the page sets an object on it, because
 * an element that is not defined yet takes an object as text.
 */
export interface MapCairnMapElement extends HTMLElement {
  /**
   * Everything the interface uses from outside itself, as a complete, plain
   * object: each member is a property of the object itself, because the element
   * copies it. The element draws once it is set. Setting it draws the map again.
   */
  services: Services | undefined;
  /**
   * The message store the page made with `createMessageStore` from the same
   * `services`, which the page keeps for its own pages. The map reads the
   * language from it in place of making one of its own, so the page and the map
   * speak one language, and a Try again in the map is the page's retry. The page
   * keeps the store given its services; the map never does. Setting a different
   * store draws the map again. `undefined` and `null` mean the map makes its
   * own.
   */
  messageStore: MessageStore | undefined;
  /**
   * The basemaps offered, as plain definitions. They are given once: leave
   * this unset when `services` has `basemaps`. Setting it draws the map again.
   */
  basemaps: readonly BasemapDefinition[] | undefined;
  /**
   * The layers a person can turn on, as definitions or a function that loads
   * them. They are given once: leave this unset unless `services.layers` is
   * `emptyLayerCatalog` itself, as any other catalog counts as given, an
   * empty one included. Setting it draws the map again.
   */
  layers: MapCairnOptions["layers"];
  /**
   * Languages to offer besides English. They are given once: leave this unset
   * when `services` has `languages`. Setting it draws the map again.
   */
  languages: readonly MapCairnLanguage[] | undefined;
  /**
   * Notes in the page's words, for what the map does not know. See
   * {@link MapCairnOptions.notes}. Setting it draws the map again. The element
   * holds the object you set, not a copy, so keep it the same and do not change
   * it afterwards. `undefined` and `null` mean none.
   */
  notes: MapCairnOptions["notes"];
  /** Where the privacy policy is, for a link in Settings (a path or an `http` or `https` address). Setting it draws the map again. */
  privacyHref: string | undefined;
  /** The About block in Help. Setting it draws the map again; the object is held, not copied. */
  about: MapCairnOptions["about"];
  /** A link to the page's About page, listed after the map credits. Setting it draws the map again; the object is held, not copied. */
  creditsLink: MapCairnOptions["creditsLink"];
  /**
   * The notice for a map that could not start or stopped working, with the
   * choice of a button, which sends `mapcairn-notice-action` and does nothing
   * else, because what a reload would reload is the page's to decide, so a page
   * that gives the button must listen for the event. The map has no words of
   * its own for this notice. Setting it draws the map again; the object is
   * held, not copied.
   */
  engineNotice: MapCairnOptions["engineNotice"];
  /** The basemap id, as the `basemap` attribute. Setting it changes a showing map. */
  basemap: string | undefined;
  /** `"light"`, `"dark"` or `"system"`, as the `theme` attribute. Setting it changes a showing map; none is `"system"`. */
  theme: ThemeChoice | undefined;
  /** The map's name, as the `label` attribute. Setting it draws the map again. */
  label: string | undefined;
  /** The starting language, as the `language` attribute. Setting it draws the map again. */
  language: string | undefined;
  /** The tools, as the `tools` attribute: read as an array, set from an array or the attribute's space-separated text. Setting it draws the map again. */
  get tools(): readonly MapTool[] | undefined;
  set tools(value: readonly MapTool[] | string | undefined);
  /**
   * The id of the map region, as the `region-id` attribute. A skip link the
   * page drew before the map existed can point at it. The ids inside the map
   * are its own. An id is unique in a page, so two maps, or a map and the
   * page, must not share one, and an empty `region-id` is an error. Setting
   * `undefined` or `null` removes the attribute. Setting it draws the map
   * again.
   */
  regionId: string | undefined;
  /**
   * Whether the map is wrapped in the page's `main` landmark, as the
   * `main-landmark` attribute. False when absent, because a page has one `main`
   * landmark. Only `true` sets it. Setting it draws the map again. In releases
   * after `0.2.0`, not in `0.2.0` or any earlier release.
   */
  mainLandmark: boolean;
  /**
   * The container for the brand in the sheet: a node the element made when it
   * was constructed, and keeps for its life. Put a mark and a name in it, with
   * `append` or by rendering into it with a framework's portal, and the sheet
   * draws them in a row above its title, in the side panel only. It is decoration: the row is hidden
   * from assistive technology and inert, so put nothing in it that a person
   * should reach. The element never moves your nodes out of it, and draws no
   * row while it holds nothing to see (no element and no text beyond white
   * space). The container itself is laid out by the map (`display: flex` and a
   * gap), so do not rely on its own `display`.
   */
  readonly brand: HTMLElement;
  /**
   * The view the map shows, or the one it last showed. Setting it moves the
   * map, and the latest of this and the `latitude`, `longitude`, `zoom` and
   * `bearing` attributes wins. Nothing is written back to an attribute.
   */
  view: ViewState | undefined;
  /** The map's handle, once it is drawn: `undefined` before and after. */
  readonly map: MapHandle | undefined;
  /**
   * The layers the map offers and whether each is on, as a store that belongs
   * to the element: the same object for the element's life, whatever redraws
   * of the map there are, so a page subscribes once. Its state is `loading`,
   * with no layers, while the element has no map drawn, and its listeners are
   * told when a map comes and goes. See {@link MapHandle.layersState}. In releases
   * after `0.2.0`, not in `0.2.0` or any earlier release.
   */
  readonly layersState: MapStore<MapLayersState>;
  /**
   * Turns a layer on or off. Does nothing while the element has no map. An
   * `enabled` that is not `true` or `false` is sent as `mapcairn-error`, as
   * any mistake in what the page gave. See {@link MapHandle.setLayerEnabled}.
   *
   */
  setLayerEnabled(id: string, enabled: boolean): void;
  /**
   * Picks a basemap as the person does in the Layers panel, so the choice is saved.
   * Does nothing while the element has no map. An `id` the map does not offer is
   * sent as `mapcairn-error`, as any mistake in what the page gave. See
   * {@link MapHandle.chooseBasemap}.
   */
  chooseBasemap(id: string): void;
  /**
   * Opens Draw showing these points as one unfinished line or outline,
   * replacing the one an earlier call showed. Does nothing while the element
   * has no map. A `mode` or a point that is not valid is sent as
   * `mapcairn-error`, checked first, so even when the page did not name the
   * `draw` tool. See
   * {@link MapHandle.showMeasurement}.
   */
  showMeasurement(mode: MeasureMode, points: readonly LatLng[]): void;
  /**
   * Closes Draw as closing it from the toolbar does, dropping a shape that was not
   * finished. Does nothing while the element has no map. See
   * {@link MapHandle.closeMeasurement}.
   *
   * @beta
   */
  closeMeasurement(): void;
  /**
   * Loads one layer again, as {@link MapHandle.refreshLayer} does: a feed or
   * query layer asks its source for fresh data, and a tile or vector tile layer
   * has its tiles requested again. Does nothing while the element has no map. An
   * `id` that is not text is sent as `mapcairn-error`, as any mistake in what
   * the page gave.
   *
   * @beta Added with the same method on the handle.
   */
  refreshLayer(id: string): void;
  /**
   * Draws shapes of the page's own in an overlay named `id`, as
   * {@link MapHandle.setOverlay} does. Does nothing while the element has no
   * map (`map` is `undefined`), and from then on the handle holds it, drawing
   * it when the engine does. An overlay goes when the element draws its map
   * again (the handle in `map` is then a new one). An `id` or shapes that are
   * not usable are sent as `mapcairn-error`.
   *
   * @beta Added with the same method on the handle.
   */
  setOverlay(id: string, overlay: MapOverlay): void;
  /**
   * Removes the overlay named `id`, as {@link MapHandle.clearOverlay} does.
   * Does nothing while the element has no map.
   *
   * @beta Added with the same method on the handle.
   */
  clearOverlay(id: string): void;
  /**
   * Shows a search result as the search box does: fits its `bounds` to at most
   * zoom 16, or moves to its `center` at zoom 14 when it has none. Does nothing
   * while the element has no map. A center or bounds that are not valid are sent
   * as `mapcairn-error`. See {@link MapHandle.showResult}.
   */
  showResult(result: Pick<SearchResult, "center" | "bounds">): void;
  /**
   * Adds commands to the command palette, which `openCommandPalette()` shows. The
   * source is a function the palette calls each time it opens and again just
   * before it runs a command. A command of yours beats one of the SDK's with
   * the same `id`, and returning `false` from its `enabledWhen` hides that one.
   * Returns a function that removes the source; calling it again does nothing.
   * The element holds the registry from its construction, so this works before
   * the map is drawn, and the source stays across redraws until it is removed.
   * See {@link MapHandle.registerCommands}.
   */
  registerCommands(source: MapCommandSource): () => void;
  /**
   * Shows the command palette. Does nothing while the element has no map.
   * The `commands` tool opens it for the person, from a Commands button and a
   * keyboard shortcut; a page that leaves that tool out calls this from its
   * own control. See {@link MapHandle.openCommandPalette}.
   */
  openCommandPalette(): void;

  /** Listens for one of the element's events, typed by its name. */
  addEventListener<K extends keyof MapCairnMapEventMap>(
    type: K,
    listener: (this: MapCairnMapElement, event: MapCairnMapEventMap[K]) => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
  /** Listens for any other event, such as a `click` or a `focusin`. */
  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): void;
  /** Stops listening for one of the element's events. */
  removeEventListener<K extends keyof MapCairnMapEventMap>(
    type: K,
    listener: (this: MapCairnMapElement, event: MapCairnMapEventMap[K]) => void,
    options?: boolean | EventListenerOptions,
  ): void;
  /** Stops listening for any other event. */
  removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ): void;
}

/**
 * What a template can give `<mapcairn-map>`, for a framework that checks the
 * tags of its templates: the attributes as markup takes them (a number may be
 * written as text) and the properties a framework sets on the element once it
 * is defined. None is required. It is the input side only: the element's
 * methods, `map`, `layersState` and `brand` are read from the element, and the
 * events are `MapCairnMapEventMap`. The framework declarations in the guide
 * "Typed use in a framework" build on it.
 *
 * `Tag` is the element's type, `MapCairnMapElement` unless the page uses
 * the one from `@mapcairn/sdk/browser`: only the properties that element has
 * are listed.
 */
export type MapCairnMapProps<Tag extends HTMLElement = MapCairnMapElement> = {
  latitude?: number | string;
  longitude?: number | string;
  zoom?: number | string;
  bearing?: number | string;
  basemap?: string;
  /** A theme choice: `"light"`, `"dark"` or `"system"`. */
  theme?: ThemeChoice;
  label?: string;
  language?: string;
  /** The tool names, separated by spaces. */
  tools?: string;
  /** The id of the map region, for a skip link that points at it. */
  "region-id"?: string;
  /** Present: the map is wrapped in the page's `main` landmark. */
  "main-landmark"?: boolean | "";
} & Partial<Pick<Tag, Extract<MapCairnMapPropertyName, keyof Tag>>>;

/**
 * The properties a template sets whose name is not also an attribute of the
 * same name, as opposed to what it reads or calls. A framework declaration uses
 * the list to tell a property from an attribute, so adding a name to it later
 * changes those declarations.
 */
export type MapCairnMapPropertyName =
  | "services"
  | "messageStore"
  | "basemaps"
  | "layers"
  | "languages"
  | "notes"
  | "privacyHref"
  | "about"
  | "creditsLink"
  | "engineNotice"
  | "regionId"
  | "mainLandmark"
  | "view";

/** The class `defineMapCairnElement` registers. */
export type MapCairnMapElementClass = new () => MapCairnMapElement;

/** How the element draws its map: `mountMapCairnWith` over some defaults, or a stand-in in a test. */
export type ElementMount = (
  element: HTMLElement,
  options: MapCairnOptions,
  slots: HostSlots,
) => MapHandle;

/** What the element class is made over. */
export interface ElementDrawing {
  /** What the definition is called: see `MapDefaults.definition`. */
  readonly definition: string;
  /** Whether the element draws nothing until its `services` is set. */
  readonly waitsForServices: boolean;
  readonly mount: ElementMount;
}
