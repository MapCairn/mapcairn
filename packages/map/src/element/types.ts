// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  BasemapDefinition,
  LatLng,
  LayerDefinition,
  MapEngineError,
  MapFeatureTap,
  MessageKey,
  MessageStore,
  PaletteSource,
  SearchResult,
  Services,
  ThemeChoice,
  TourStep,
  ViewState,
} from "@mapcairn/core";
import type { MountMapError } from "./MountMapError";
import type { MeasureMode } from "./measureMode";
import type { MapLayersState, MapStore } from "./stores";
import type { MapTool } from "./tools";

/** A language a page adds to English, as plain data. */
export interface MountLanguage {
  /** A language tag such as `"af"`. Each language has its own, and `"en-GB"` is taken by English. */
  readonly tag: string;
  /** The language's name, in that language. It is what the language switcher shows. */
  readonly label: string;
  /** The reading direction, when it is not the one the tag implies. */
  readonly direction?: "ltr" | "rtl";
  /** The text, by message key. A key left out reads in English. */
  readonly messages: Partial<Record<MessageKey, string>>;
}

/**
 * A link a page gives the map: where it goes and what it is called. A link
 * whose address the part that draws it does not accept is a `MountMapError`
 * that names the property, and is left out again where it is drawn: the link
 * out of the About block (`about.link`) takes an absolute `http` or `https`
 * address only, and `about.homeLink` and `creditsLink` also take a path on the
 * page's own site (`/about`). Neither takes `javascript:`, `data:`, another
 * scheme or `//other.example`. A link needs an address and a name, so an empty
 * one is an error.
 */
export interface MountLink {
  /** An `http` or `https` address, or, where the link allows it, a path on the page's site. */
  readonly href: string;
  /** A name that says where the link goes, not "click here". A message key, or text as written. It is read in the map's language and is not marked with a `lang` of its own. */
  readonly label: string;
}

/**
 * The About block a page adds to Help: a heading, a line of text and up to two
 * links.
 */
export interface MountAbout {
  /** The block's heading. A message key, or text as written. It is a heading, so an empty one is an error. */
  readonly heading: string;
  /** What the page says about itself, as plain text. */
  readonly text: string;
  /** A link out, opened in a new tab. */
  readonly link: MountLink;
  /** A link to the page's own page about the site, opened in the same tab and shown first. */
  readonly homeLink?: MountLink;
}

/**
 * Notes a page words for what it knows and the map does not: which service
 * answers a request and what is sent to it. Each is a message key, or text as
 * written, and a note left out keeps the map's neutral default. Text is read in
 * the map's language and is not marked with a `lang` of its own, so give it in
 * that language.
 */
export interface MountNotes {
  /** The privacy statement under Privacy in Settings. Leave it and `privacyHref` out and Settings has no Privacy part. */
  readonly privacy?: string;
  /** The note under the buttons of the directions panel. */
  readonly routing?: string;
  /** The note under "Look up address" on the pin card. */
  readonly pinLookup?: string;
}

/**
 * What a page says when its map cannot run, and what it offers to do about
 * it. The map has no words of its own for this notice, so it draws one only
 * when the page gives these, and it never reloads, because what a reload would
 * reload is the page's to decide. A map on a device with no WebGL, or whose
 * interface could not load, is said in the map's place and not here.
 */
export interface MountEngineNotice {
  /** Said when the map could not start. A message key, or text as written. It cannot be empty. */
  readonly failed: string;
  /** Said when the map stopped working after it had started. It cannot be empty. */
  readonly stopped: string;
  /**
   * The name of a button, such as "Reload the page". Pressing it sends the
   * `noticeaction` event (`mapcairn-notice-action` on the element) and nothing
   * else: what it does, such as reloading the page, is the page's to decide,
   * so a page that gives `action` must listen for the event, or the button does
   * nothing. An empty or blank text, or leaving it out, means no action: the notice has
   * only Dismiss.
   */
  readonly action?: string;
}

/**
 * One step of a tour: what `TourStep` of `@mapcairn/core` holds, with the
 * heading and the text as plain text, a message key or text as written. The
 * `id` is unique among the steps, `advance` is how the step ends, `target` a
 * control to ring, `side` the side of the panel layout the card sits against
 * and `opens` the section Layers opens on while the step is current. It
 * applies only when Layers is opened while that step is current, so a step
 * whose action is inside the sheet puts `opens` on the step that opens it. Each
 * value is checked when the map is mounted.
 *
 * @deprecated The first-visit tour is removed in a later release. Delete the `tour` option; there is no replacement.
 */
export interface MountTourStep extends Omit<TourStep, "heading" | "text"> {
  /** The step's heading. */
  readonly heading: string;
  /** What the step asks the person to do. */
  readonly text: string;
}

/**
 * The words of a card of the tour that is not a step. A message key, or text as written. Neither can be empty.
 *
 * @deprecated The first-visit tour is removed in a later release. Delete the `tour` option; there is no replacement.
 */
export interface MountTourCard {
  /** The card's heading. */
  readonly heading: string;
  /** The card's text. */
  readonly text: string;
}

/**
 * A first-visit tour a page gives its map: a welcome card, steps that each end
 * when the person does what they ask, and an ending. The map has no tour of its
 * own, because the words and the steps are the page's.
 *
 * @deprecated The first-visit tour is removed in a later release. Delete the `tour` option; there is no replacement.
 */
export interface MountTour {
  /**
   * The tour's version, a whole number from 1. The answer is saved with it, so
   * a higher number offers the tour again to a person who answered a lower one.
   * Help can start the tour at any time. The welcome card is offered only where
   * the settings are kept, and not for a visit that arrives by a shared link
   * that carries a view, layers or shapes.
   */
  readonly version: number;
  /** The steps, in order: at least one. */
  readonly steps: readonly MountTourStep[];
  /** The welcome card, offered on a first visit. */
  readonly welcome: MountTourCard & {
    /**
     * Said once when the card appears, which takes no focus. It cannot be
     * empty. Where the settings are not kept, as in `@mapcairn/sdk/browser`,
     * the welcome card is never offered, so it is never said there.
     */
    readonly announcement: string;
  };
  /** The card shown after the last step. */
  readonly ending: MountTourCard;
}

/**
 * What a map is mounted with, besides its element. Every option is optional.
 */
export interface MapCairnOptions {
  /**
   * The view to start on when neither the shared link `services.url` reads nor
   * a saved `lastView` has one. A view of the whole world when left out.
   */
  readonly view?: ViewState;
  /**
   * The basemaps offered, as plain definitions. When left out, those the
   * services offer, or else the SDK's built-in basemaps.
   */
  readonly basemaps?: readonly BasemapDefinition[];
  /**
   * The id of the basemap to start on when neither the shared link nor the
   * saved choice names one on offer. The default of the basemaps, for the
   * theme, when left out. A later change applies to the map that is showing,
   * over the link and the saved choice, until the person picks another.
   */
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
   * event, and the rest are kept.
   */
  readonly layers?:
    | readonly LayerDefinition[]
    | (() => Promise<readonly LayerDefinition[]>);
  /** Languages to offer besides English. The language switcher is in Settings. */
  readonly languages?: readonly MountLanguage[];
  /**
   * The tag of the language to start on: one the page offers, or `"en-GB"`
   * when it offers none. Left as the settings have it when left out.
   */
  readonly language?: string;
  /** The theme choice to write to the settings. Left as the definition's defaults have it when left out. */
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
  /** Notes in the page's words. See {@link MountNotes}. Setting them draws the map again. */
  readonly notes?: MountNotes;
  /**
   * Where the privacy policy is, shown as a link under Privacy in Settings: a
   * path on the page's site (`/privacy`) or an `http` or `https` address. Any
   * other address (`javascript:`, `data:`, `//other.example`) is a
   * `MountMapError` naming this option. No link when left out or empty.
   */
  readonly privacyHref?: string;
  /** The About block in Help. None when left out. */
  readonly about?: MountAbout;
  /** A link to the page's own About page, listed after the map credits. None when left out. */
  readonly creditsLink?: MountLink;
  /** The notice for a map that cannot run. None when left out. */
  readonly engineNotice?: MountEngineNotice;
  /**
   * The first-visit tour. None when left out: the map then has no tour, and Help offers none. Setting it draws the map again.
   *
   * @deprecated The first-visit tour is removed in a later release. It still works, and warns once each time a map is drawn with one. Delete the option; there is no replacement.
   */
  readonly tour?: MountTour;
  /**
   * Whether the map is wrapped in the page's `main` landmark. False when left
   * out, because a page has one `main` landmark and usually has its own.
   */
  readonly mainLandmark?: boolean;
  /**
   * The message store the page made with `createMessageStore` from the same
   * `services`, and keeps for its own pages: the map reads the language from it
   * in place of making one of its own, so the page and the map are always in one
   * language, and the Try again of a language that failed to load asks the
   * page's store, which the page's `lang` follows. The map does not hand the
   * store its services: the page does, as it does for its own pages. Left out,
   * the map makes its own.
   */
  readonly messageStore?: MessageStore;
  /**
   * The services, whole or in part, that the definition's defaults build on,
   * as a plain object. What the defaults say these offer as a catalogue cannot
   * also be given as `basemaps`, `layers` or `languages`. For `map`'s own
   * definition they must be the whole of `Services`, and of layer catalogues
   * only `emptyLayerCatalogue` itself counts as none.
   */
  readonly services?: Partial<Services>;
}

/** Options for {@link MapHandle.setView}. */
export interface SetViewOptions {
  /** Whether the map moves smoothly. True when left out, unless the person asks for reduced motion. */
  readonly animate?: boolean;
}

/** What {@link MapHandle.update} can change after the map is mounted. */
export interface MapUpdate {
  /** The id of a basemap in the catalogue. */
  readonly basemap?: string;
  /** The theme choice. */
  readonly theme?: ThemeChoice;
}

/** What a map reports, by event name. Payloads are plain data. */
export interface MapHandleEvents {
  /** The map stopped moving: the view it now shows. */
  readonly viewchange: ViewState;
  /** The map was clicked or tapped at this position. */
  readonly click: LatLng;
  /** A point, shape or line of a layer was tapped. Not emitted while the measure, draw or directions tool is on. */
  readonly featuretap: MapFeatureTap;
  /**
   * The engine failed (`MapEngineError`), or the layers a page gave cannot all
   * be used (`MountMapError`): the function that loads them failed (kind
   * `layers-unavailable`), or a layer it returned was left out because it is
   * not valid or needs `services.layerSource` (kind `invalid-option`).
   */
  readonly error: MapEngineError | MountMapError;
  /**
   * The button of a notice the page worded was pressed: today the action of
   * `engineNotice`. What it does is the page's to decide.
   */
  readonly noticeaction: NoticeAction;
}

/**
 * Which notice's button was pressed.
 */
export interface NoticeAction {
  /**
   * The notice. The known value is `"engine"`, the notice for a map that could
   * not start or stopped. Other kinds may be added, so a listener needs a
   * default for a value it does not know.
   */
  readonly notice: string;
}

/** A map that was drawn in an element. */
export interface MapHandle {
  /** Resolves when the engine is drawing. Rejects with a `MapEngineError` when it cannot start, or a `MountMapError` of kind `destroyed`. */
  readonly ready: Promise<void>;
  /** The view the map shows, or last showed after `destroy()`. */
  getView(): ViewState;
  /** Moves the map. Does nothing after `destroy()`. */
  setView(view: Partial<ViewState>, options?: SetViewOptions): void;
  /**
   * Shows a search result as the search box does: the map fits the result's
   * `bounds` to at most zoom 16, or, for a result with no `bounds`, moves to its
   * `centre` at zoom 14. Only `centre` and `bounds` are read. It waits for the
   * map to draw, and does nothing after `destroy()`.
   * @throws MountMapError when the centre or a corner of the bounds is not a
   * position (a latitude from -90 to 90, a longitude from -180 to 180; a
   * west or east edge of the bounds may run from -540 to 540, for a box
   * across the antimeridian, no more than 360 apart).
   */
  showResult(result: Pick<SearchResult, "centre" | "bounds">): void;
  /** Changes the basemap or the theme. Does nothing after `destroy()`. */
  update(update: MapUpdate): void;
  /**
   * Picks a basemap as the person does in Layers: the choice is saved, and
   * written to the shared link, once the map has loaded it, and a basemap whose
   * provider proves to be down is undone. `update({ basemap })` is the page's
   * own choice and saves nothing. Does nothing after `destroy()`. In releases
   * after `0.2.0`, not in `0.2.0` or any earlier release.
   * @throws MountMapError when `id` is not a basemap the map offers.
   */
  chooseBasemap(id: string): void;
  /**
   * Opens Draw showing these points as one unfinished line (`"distance"`) or
   * outline (`"area"`), so the person sees the length or area. A later call
   * replaces the unfinished shape an earlier call made. A shape the person had
   * unfinished is finished first when it is valid and dropped when it is not,
   * with no spoken outcome; a finished shape stays. No points shows Draw with
   * nothing from the call. Focus moves into the toolbar. The input is checked
   * first, so a bad mode or point is an error even when the page did not name
   * the `draw` tool. Then it does nothing when the page did not name `draw`,
   * before the interface has drawn, and after `destroy()`. The points are
   * copied.
   * @throws MountMapError when `mode` is not `"distance"` or `"area"`, or a
   * point has a latitude outside -90 to 90 or a longitude outside -180 to 180.
   */
  showMeasurement(mode: MeasureMode, points: readonly LatLng[]): void;
  /**
   * The layers the map offers and whether each is on, as a store: read it with
   * `getState()` and listen with `subscribe(listener)`. It is `loading`, with
   * no layers, until the map has drawn its interface and after `destroy()`.
   *
   */
  readonly layersState: MapStore<MapLayersState>;
  /**
   * Turns a layer on or off, as its switch does. An id the map does not offer is
   * ignored, and so is a call before the interface has drawn and after
   * `destroy()`.
   * @throws MountMapError when `enabled` is not `true` or `false`.
   */
  setLayerEnabled(id: string, enabled: boolean): void;
  /**
   * Adds commands to the command palette, which `openPalette()` shows. The
   * source is a function the palette calls each time it opens and again just
   * before it runs a command, so it can list what exists at that moment. A
   * command of yours beats one of the SDK's with the same `id`, and returning
   * `false` from its `enabledWhen` hides that one. Returns a function that
   * removes the source; calling it again does nothing. The source stays when
   * the map is drawn again, and ends when the map is destroyed. After
   * `destroy()` this adds nothing.
   */
  registerCommands(source: PaletteSource): () => void;
  /**
   * Shows the command palette, a dialog that lists the registered commands and
   * finds them as a person types. It does nothing before the interface has
   * drawn and after `destroy()`. Nothing opens it for the person yet: a page
   * calls this from its own control.
   */
  openPalette(): void;
  /** Listens for an event and returns the function that stops listening. */
  on<K extends keyof MapHandleEvents>(
    type: K,
    listener: (event: MapHandleEvents[K]) => void,
  ): () => void;
  /** Removes the map and everything it added to the page. Safe to call again. */
  destroy(): void;
}
