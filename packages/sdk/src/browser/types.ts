// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  BasemapDefinition,
  FeatureSelection,
  LayerDefinition,
  LayerSource,
  LayersLoader,
  LocationProvider,
  RequestHook,
  RoutingProvider,
  SearchProvider,
  SuggestionProvider,
  ThemeChoice,
  ViewState,
} from "@mapcairn/core";
import type {
  MapCairnAbout,
  MapCairnEngineNotice,
  MapCairnLanguage,
  MapCairnLink,
  MapCairnNotes,
  MapTool,
} from "@mapcairn/map";

export type {
  MapCairnAbout,
  MapCairnEngineNotice,
  MapCairnLanguage,
  MapCairnLink,
  MapCairnNotes,
  MapHandle,
  MapHandleEvents,
  MapOverlay,
  MapUpdate,
  NoticeAction,
  SetViewOptions,
} from "@mapcairn/map";

/**
 * The providers a page writes itself, a part of `Services`. Each is optional. A tool that needs one
 * (`"search"`, `"directions"`, `"locate"`) is left out, with one warning that
 * names the fix, when it is missing.
 */
export interface MapCairnProviders {
  /** Finds places by name. Throw `SearchError` when a search fails. */
  readonly search?: SearchProvider;
  /** Suggests places while a person types. */
  readonly suggestions?: SuggestionProvider;
  /** Finds where the person is. Throw `LocationError` when it cannot. */
  readonly location?: LocationProvider;
  /**
   * Finds routes and travel-time areas for the `"directions"` tool, which also
   * offers a search for places when `search` is given. Throw `RoutingError`
   * when it cannot. Give the credits its service asks for as `credits`; the map
   * lists them while a route or area is drawn.
   */
  readonly routing?: RoutingProvider;
  /**
   * Loads the features of a layer that comes from a feed or a query, and
   * answers a tap on a layer that identifies. Needed by such layers only.
   */
  readonly layerSource?: LayerSource;
  /**
   * The set of selected features, kept wherever the page likes: make one with
   * `createMemoryFeatureSelection`, or write your own store. Given, the open
   * feature's card has a Select toggle, the selected features are marked on the
   * map and a change a person makes is announced. Without it the map offers no
   * selection. A change the page makes in the store is drawn, not announced.
   */
  readonly selection?: FeatureSelection;
}

/** Everything `mountMap` takes. Every option is optional. */
export interface MapCairnOptions {
  /** The starting view. A view of the whole world when left out. */
  readonly view?: ViewState;
  /** The basemaps offered. The SDK's built-in basemaps when left out. */
  readonly basemaps?: readonly BasemapDefinition[];
  /** The id of the basemap to start on. The default of the basemaps, for the theme, when left out. */
  readonly basemap?: string;
  /**
   * The layers a person can turn on, as plain definitions or a function that
   * loads them. The layers are listed in the Layers sheet, so name
   * `"layers"` in `tools`; without it they are not shown, and the map warns
   * once. Every layer starts off. A list is checked when the map is mounted,
   * even when `"layers"` is not named, and throws if it is not valid or if a layer
   * in it needs `services.layerSource` (a feed, a query or a heatmap layer, or
   * a tile layer with an `identify` block) and none was given. A tile or vector
   * layer without an `identify` block never needs one. A function that fails, a
   * layer it returns that is not valid and one that needs
   * `services.layerSource` when there is none are reported through the `error`
   * event, and the rest are kept. The function is called with `{ signal }`, and
   * `signal` fires when the map is destroyed; it may take no parameter.
   */
  readonly layers?: readonly LayerDefinition[] | LayersLoader;
  /** Languages to offer besides English. The language switcher is in Settings. */
  readonly languages?: readonly MapCairnLanguage[];
  /** The tag of the language to start on, from `languages` or `"en-US"`. The browser's choice when left out. */
  readonly language?: string;
  /** `"system"` (when left out) follows the device. */
  readonly theme?: ThemeChoice;
  /** The name of this map. Give each of several maps on a page its own. */
  readonly label?: string;
  /** The tools to add. None when left out: zoom, the compass, the credits and the scale are always there. */
  readonly tools?: readonly MapTool[];
  /**
   * The id of the map region, so a skip link the page drew before the map
   * existed can point at it. Text without spaces. The region has no id when
   * left out. The ids that link parts inside the map to each other are the
   * map's own and are not affected. An id is unique in a page, so two maps, or
   * a map and the page, must not share one, and an empty text is an error.
   */
  readonly regionId?: string;
  /**
   * Whether the map is wrapped in the page's `main` landmark. False when left
   * out, because a page has one `main` landmark and usually has its own.
   */
  readonly mainLandmark?: boolean;
  /** Notes in the page's words, for what the map does not know. See `MapCairnNotes`. */
  readonly notes?: MapCairnNotes;
  /**
   * Where the privacy policy is, shown as a link under Privacy in Settings: a
   * path on the page's site (`/privacy`) or an `http` or `https` address. Any
   * other address (`javascript:`, `data:`, `//other.example`) is a
   * `MapCairnError` naming this option. No link when left out or empty.
   */
  readonly privacyHref?: string;
  /** The About block in Help. None when left out. */
  readonly about?: MapCairnAbout;
  /** A link to the page's own About page, listed after the map credits. None when left out. */
  readonly creditsLink?: MapCairnLink;
  /** The notice for a map that cannot run, with the choice of a button that sends the `noticeAction` event, which the page must listen for. None when left out. */
  readonly engineNotice?: MapCairnEngineNotice;
  /** The providers the page writes. */
  readonly services?: MapCairnProviders;
  /**
   * For a page behind a login: called for each request the map's engine makes
   * (basemap tiles, styles, sprites and glyphs, and an image export), with
   * `{ url }`, and may return headers and a `credentials` mode, or a promise of
   * them. Nothing else is applied. A hook that throws, or returns anything
   * malformed, fails that request as `network` with a fixed message that holds
   * none of its text. It does not reach the providers in `services`: give each
   * of those its own `requestInit`. The request goes to the engine's cache, so
   * the page's server should mark an authorized answer
   * `Cache-Control: private, no-store`.
   */
  readonly requestInit?: RequestHook;
}
