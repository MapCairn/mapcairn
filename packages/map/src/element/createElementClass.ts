// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createCommandRegistry,
  type LatLng,
  type MapCommandSource,
  type MessageStore,
  type SearchResult,
  type Services,
  type ThemeChoice,
  type ViewState,
} from "@mapcairn/core";
import type {
  ElementDrawing,
  MapCairnMapElement,
  MapCairnMapElementClass,
} from "./elementTypes";
import { samePlainData, sameServices } from "./equality";
import type { HostContent } from "./hostText";
import { MapCairnError } from "./MapCairnError";
import type { MeasureMode } from "./measureMode";
import { type MapLayersState, type MapStore, NO_LAYERS } from "./stores";
import type { MapTool } from "./tools";
import type {
  MapCairnLanguage,
  MapCairnOptions,
  MapHandle,
  MapHandleEvents,
  MapOverlay,
} from "./types";
import { WORLD_VIEW } from "./validate";

/** What each map event is called on the element. */
const EVENT_NAMES = {
  viewChange: "mapcairn-view-change",
  click: "mapcairn-click",
  featureClick: "mapcairn-feature-click",
  error: "mapcairn-error",
  noticeAction: "mapcairn-notice-action",
} as const satisfies Record<keyof MapHandleEvents, string>;

/** The view attributes, and the part of a view each one sets. */
const VIEW_ATTRIBUTES = {
  latitude: "lat",
  longitude: "lng",
  zoom: "zoom",
  bearing: "bearing",
} as const;

/** The data properties a page may set before the element is defined. */
const DATA_PROPERTIES = [
  "services",
  "basemaps",
  "layers",
  "languages",
  "regionId",
  "mainLandmark",
  "messageStore",
  "notes",
  "privacyHref",
  "about",
  "creditsLink",
  "engineNotice",
  "basemap",
  "theme",
  "label",
  "language",
  "tools",
];

/** The attributes that name the map and its tools, and shape its page, which are read when the map is drawn. */
const DRAWING_ATTRIBUTES = [
  "label",
  "language",
  "tools",
  "region-id",
  "main-landmark",
];

/** The attributes that change a map that is showing. */
const LIVE_ATTRIBUTES = ["basemap", "theme"];

/**
 * What marks a class as this element's, so a second copy of the SDK on a page
 * can tell it from another element's. `0.2.0` knows this mark only, and takes
 * a class that has it for its own: it draws with defaults and no `services`.
 *
 * This mark, {@link SERVICES_ELEMENT_MARKER}, {@link DEFINITION_MARKER} and the
 * bundle's definition id are internal and untyped: published bundles detect
 * each other by their names and values, so a test freezes them.
 */
export const ELEMENT_MARKER = "mapcairnMapElement";

/**
 * The mark of a class that waits for `services`. It is another than
 * {@link ELEMENT_MARKER}, so a `0.2.0` bundle that finds the name taken by one
 * says so, instead of leaving its page's tags empty.
 */
export const SERVICES_ELEMENT_MARKER = "mapcairnServicesElement";

/** Where a class of this element says which definition made it. */
export const DEFINITION_MARKER = "mapcairnDefinition";

/** The attributes a property of the element reflects. */
type ReflectedAttribute = "basemap" | "theme" | "label" | "language" | "tools";

type ViewAttribute = keyof typeof VIEW_ATTRIBUTES;

/** The parts of a view that were written and not yet drawn. */
type ViewParts = { [Part in (typeof VIEW_ATTRIBUTES)[ViewAttribute]]?: number };

/** What a page gave, with none as `undefined`: a framework sets `undefined` or `null` to say none, and both mean it. */
function noneAsUndefined<T>(value: T | null | undefined): T | undefined {
  return value ?? undefined;
}

function isViewAttribute(name: string): name is ViewAttribute {
  return name in VIEW_ATTRIBUTES;
}

function viewFrom(base: ViewState, parts: ViewParts): ViewState {
  return {
    center: {
      lat: parts.lat ?? base.center.lat,
      lng: parts.lng ?? base.center.lng,
    },
    zoom: parts.zoom ?? base.zoom,
    bearing: parts.bearing ?? base.bearing,
  };
}

function sameView(a: ViewState, b: ViewState): boolean {
  return (
    a.center.lat === b.center.lat &&
    a.center.lng === b.center.lng &&
    a.zoom === b.zoom &&
    a.bearing === b.bearing
  );
}

/** The options the `region-id` and `main-landmark` attributes give, and none for one that is absent. */
function pageStructure(
  element: HTMLElement,
): Pick<MapCairnOptions, "regionId" | "mainLandmark"> {
  const regionId = element.getAttribute("region-id");
  return {
    ...(regionId === null ? {} : { regionId }),
    ...(element.hasAttribute("main-landmark") ? { mainLandmark: true } : {}),
  };
}

/** The tools a `tools` attribute names, and none when it is absent: an empty attribute names no optional tool. */
function toolsFrom(text: string | null): MapTool[] | undefined {
  return text === null
    ? undefined
    : (text.split(/\s+/).filter(Boolean) as MapTool[]);
}

function viewAttributeValue(name: ViewAttribute, value: string): number {
  const number = value.trim() === "" ? Number.NaN : Number(value);
  if (!Number.isFinite(number)) {
    throw new MapCairnError(
      "invalid-option",
      `The ${name} attribute must be a number, for example ${name}="5".`,
    );
  }
  return number;
}

/**
 * Makes the class of the `<mapcairn-map>` element over how a definition draws
 * a map. It needs a browser: it is only called where `HTMLElement` exists.
 */
export function createElementClass(
  drawing: ElementDrawing,
): MapCairnMapElementClass {
  class MapCairnMap extends HTMLElement implements MapCairnMapElement {
    static readonly mapcairnDefinition = drawing.definition;
    static readonly observedAttributes = [
      ...Object.keys(VIEW_ATTRIBUTES),
      ...LIVE_ATTRIBUTES,
      ...DRAWING_ATTRIBUTES,
    ];

    #services: Services | undefined;
    #basemaps: MapCairnOptions["basemaps"];
    #layers: MapCairnOptions["layers"];
    #languages: readonly MapCairnLanguage[] | undefined;
    #messageStore: MessageStore | undefined;
    #handle: MapHandle | undefined;
    #lastView: ViewState | undefined;
    /** The view the element last asked the map for, until the map reports one. */
    #asked: ViewState | undefined;
    /** A view asked of this map that it has not reported yet, so a new map is asked for it too. */
    #unreported: ViewState | undefined;
    #upgradedView: ViewState | undefined;
    #pending: ViewParts = {};
    /** A basemap written to a showing map and not yet given to it. */
    #pendingBasemap: string | undefined;
    #scheduled = false;
    #remount = false;
    readonly #brand: HTMLElement;
    /** The command palette's registry, made once so a page can register before the map is drawn and keep its commands across redraws. */
    readonly #commands = createCommandRegistry();
    /** The layer store the page holds: it reads whichever map is drawn, so it outlives each one. */
    readonly #layersState: MapStore<MapLayersState> = {
      getState: () => this.#handle?.layersState.getState() ?? NO_LAYERS,
      subscribe: (listener) => {
        const entry = () => listener();
        this.#layersStateListeners.add(entry);
        return () => {
          this.#layersStateListeners.delete(entry);
        };
      },
    };
    readonly #layersStateListeners = new Set<() => void>();
    /** The state the listeners last heard of. */
    #heardLayersState: MapLayersState = NO_LAYERS;
    /** Stops listening to the layers of the map that is drawn. */
    #stopLayersState: (() => void) | undefined;
    /** The words and links the page gave, which are only the ones it set. */
    readonly #words: { -readonly [K in keyof HostContent]: HostContent[K] } =
      {};

    constructor() {
      super();
      this.#brand = document.createElement("div");
      // A value set on the element before this class was defined sits on the
      // element itself and would hide the setters below, so it is set again.
      for (const name of DATA_PROPERTIES) {
        if (Object.hasOwn(this, name)) {
          const value = Reflect.get(this, name);
          Reflect.deleteProperty(this, name);
          Reflect.set(this, name, value);
        }
      }
      // The view is set again when the element connects, after the attributes
      // the page's markup gave it, which the browser reports after this.
      if (Object.hasOwn(this, "view")) {
        this.#upgradedView = Reflect.get(this, "view");
        Reflect.deleteProperty(this, "view");
      }
      Reflect.deleteProperty(this, "map");
      Reflect.deleteProperty(this, "brand");
    }

    get brand() {
      return this.#brand;
    }

    get notes() {
      return this.#words.notes;
    }
    set notes(value) {
      this.#word("notes", value);
    }
    get privacyHref() {
      return this.#words.privacyHref;
    }
    set privacyHref(value) {
      this.#word("privacyHref", value);
    }
    get about() {
      return this.#words.about;
    }
    set about(value) {
      this.#word("about", value);
    }
    get creditsLink() {
      return this.#words.creditsLink;
    }
    set creditsLink(value) {
      this.#word("creditsLink", value);
    }
    get engineNotice() {
      return this.#words.engineNotice;
    }
    set engineNotice(value) {
      this.#word("engineNotice", value);
    }

    /** Keeps one of the words and links a page gave, and draws the map again when it differs. */
    #word<K extends keyof HostContent>(key: K, given: HostContent[K] | null) {
      const value = noneAsUndefined(given);
      if (samePlainData(value, this.#words[key])) {
        return;
      }
      if (value === undefined) {
        delete this.#words[key];
      } else {
        this.#words[key] = value;
      }
      this.#dataChanged();
    }

    get basemap() {
      return this.#reflected("basemap");
    }
    set basemap(value) {
      this.#reflect("basemap", value);
    }
    get theme() {
      return this.#reflected("theme") as ThemeChoice | undefined;
    }
    set theme(value) {
      this.#reflect("theme", value);
    }
    get label() {
      return this.#reflected("label");
    }
    set label(value) {
      this.#reflect("label", value);
    }
    get language() {
      return this.#reflected("language");
    }
    set language(value) {
      this.#reflect("language", value);
    }
    get tools(): MapTool[] | undefined {
      return toolsFrom(this.getAttribute("tools"));
    }
    /** Takes the array a page sets, or the attribute's text, which a framework that sets properties may give. */
    set tools(value: readonly MapTool[] | string | null | undefined) {
      this.#reflect(
        "tools",
        typeof value === "string" || value == null ? value : value.join(" "),
      );
    }

    #reflected(attribute: ReflectedAttribute) {
      return this.getAttribute(attribute) ?? undefined;
    }

    /** Writes a property to its attribute, which `undefined` and `null` remove: a framework sets them to say none. */
    #reflect(attribute: ReflectedAttribute, value: string | null | undefined) {
      if (value === undefined || value === null) {
        this.removeAttribute(attribute);
      } else {
        this.setAttribute(attribute, String(value));
      }
    }

    get regionId() {
      return this.getAttribute("region-id") ?? undefined;
    }
    set regionId(value) {
      // A framework may set `undefined` or `null` to say "none", which an
      // attribute would otherwise read as the text "undefined" or "null".
      if (value === undefined || value === null) {
        this.removeAttribute("region-id");
      } else {
        this.setAttribute("region-id", String(value));
      }
    }
    get mainLandmark() {
      return this.hasAttribute("main-landmark");
    }
    set mainLandmark(value) {
      this.toggleAttribute("main-landmark", value === true);
    }

    get services() {
      return this.#services;
    }
    set services(value) {
      const given = noneAsUndefined(value);
      if (sameServices(given, this.#services)) {
        return;
      }
      this.#services = given;
      this.#dataChanged();
    }
    get basemaps() {
      return this.#basemaps;
    }
    set basemaps(value) {
      const given = noneAsUndefined(value);
      if (samePlainData(given, this.#basemaps)) {
        return;
      }
      this.#basemaps = given;
      this.#dataChanged();
    }
    get layers() {
      return this.#layers;
    }
    set layers(value) {
      const given = noneAsUndefined(value);
      if (samePlainData(given, this.#layers)) {
        return;
      }
      this.#layers = given;
      this.#dataChanged();
    }
    get messageStore() {
      return this.#messageStore;
    }
    set messageStore(value) {
      const store = noneAsUndefined(value);
      if (store === this.#messageStore) {
        return;
      }
      this.#messageStore = store;
      this.#dataChanged();
    }
    get languages() {
      return this.#languages;
    }
    set languages(value) {
      const given = noneAsUndefined(value);
      if (samePlainData(given, this.#languages)) {
        return;
      }
      this.#languages = given;
      this.#dataChanged();
    }

    get map() {
      return this.#handle;
    }

    get layersState() {
      return this.#layersState;
    }

    setLayerEnabled(id: string, enabled: boolean) {
      this.#report(() => this.#handle?.setLayerEnabled(id, enabled));
    }

    chooseBasemap(id: string) {
      this.#report(() => this.#handle?.chooseBasemap(id));
    }

    showMeasurement(mode: MeasureMode, points: readonly LatLng[]) {
      this.#report(() => this.#handle?.showMeasurement(mode, points));
    }

    closeMeasurement() {
      this.#report(() => this.#handle?.closeMeasurement());
    }

    refreshLayer(id: string) {
      this.#report(() => this.#handle?.refreshLayer(id));
    }

    setOverlay(id: string, overlay: MapOverlay) {
      this.#report(() => this.#handle?.setOverlay(id, overlay));
    }

    clearOverlay(id: string) {
      this.#report(() => this.#handle?.clearOverlay(id));
    }

    showResult(result: Pick<SearchResult, "center" | "bounds">) {
      this.#report(() => this.#handle?.showResult(result));
    }

    registerCommands(source: MapCommandSource) {
      return this.#commands.register("host", source);
    }

    openCommandPalette() {
      this.#handle?.openCommandPalette();
    }

    /** Tells the layer store's listeners when what it reads is another state than they last heard of. */
    #layersStateChanged() {
      const next = this.#layersState.getState();
      if (next === this.#heardLayersState) {
        return;
      }
      this.#heardLayersState = next;
      for (const listener of [...this.#layersStateListeners]) {
        listener();
      }
    }

    get view() {
      return this.#handle?.getView() ?? this.#lastView;
    }
    set view(value) {
      if (value === undefined || value === null) {
        return;
      }
      if (this.#handle === undefined) {
        this.#lastView = value;
        this.#pending = {};
        this.#schedule();
        return;
      }
      this.#moveTo({
        lat: value.center.lat,
        lng: value.center.lng,
        zoom: value.zoom,
        bearing: value.bearing,
      });
    }

    connectedCallback() {
      if (this.#upgradedView !== undefined) {
        this.view = this.#upgradedView;
        this.#upgradedView = undefined;
      }
      this.#schedule();
    }

    disconnectedCallback() {
      this.#schedule();
    }

    attributeChangedCallback(
      name: string,
      before: string | null,
      value: string | null,
    ) {
      if (before !== value) {
        this.#attributeChanged(name, value);
      }
      // A map that could not be drawn is tried again on any change.
      if (this.isConnected && this.#handle === undefined) {
        this.#schedule();
      }
    }

    #attributeChanged(name: string, value: string | null) {
      if (isViewAttribute(name)) {
        this.#viewAttributeChanged(name, value);
      } else if (DRAWING_ATTRIBUTES.includes(name)) {
        this.#dataChanged();
      } else if (this.#handle !== undefined) {
        if (name === "basemap") {
          this.#writeBasemap(value ?? undefined);
        } else {
          this.#report(() => this.#updateTheme(value));
        }
      }
    }

    #viewAttributeChanged(name: ViewAttribute, value: string | null) {
      if (value === null) {
        return;
      }
      this.#report(() => {
        this.#moveTo({
          [VIEW_ATTRIBUTES[name]]: viewAttributeValue(name, value),
        });
      });
    }

    #updateTheme(value: string | null) {
      const theme = (value ?? "system") as ThemeChoice;
      this.#handle?.update({ theme });
    }

    /**
     * Keeps a basemap for the next microtask. The same tick may also give the
     * list that offers it, so it is checked by the map that tick leaves.
     */
    #writeBasemap(id: string | undefined) {
      this.#pendingBasemap = id;
      this.#schedule();
    }

    #applyBasemap(handle: MapHandle) {
      const basemap = this.#pendingBasemap;
      if (basemap === undefined) {
        return;
      }
      this.#pendingBasemap = undefined;
      this.#report(() => handle.update({ basemap }));
    }

    /** Keeps a change of view for the next microtask, so changes written in one tick are one move. */
    #moveTo(parts: ViewParts) {
      this.#pending = { ...this.#pending, ...parts };
      this.#schedule();
    }

    /**
     * Moves the map to what was written since the last move, on top of the
     * view the element last asked for (or the one the map reported since), so
     * a change made while an earlier one is still moving does not undo it.
     */
    #applyPending(handle: MapHandle) {
      if (Object.keys(this.#pending).length === 0) {
        return;
      }
      const next = viewFrom(this.#asked ?? handle.getView(), this.#pending);
      this.#pending = {};
      this.#report(() => {
        this.#askForView(handle, next);
        this.#asked = next;
      });
    }

    /** Moves the map unless it is there already, and remembers the view until the map reports one. */
    #askForView(handle: MapHandle, next: ViewState) {
      const before = this.#unreported;
      if (sameView(handle.getView(), next)) {
        this.#unreported = undefined;
        return;
      }
      // Set first: a jump is reported before `setView` returns.
      this.#unreported = next;
      try {
        handle.setView(next);
      } catch (error) {
        this.#unreported = before;
        throw error;
      }
    }

    #dataChanged() {
      // Kept while out of the page too: the element may be back within the tick.
      this.#remount = true;
      if (this.isConnected) {
        this.#schedule();
      }
    }

    #schedule() {
      if (this.#scheduled) {
        return;
      }
      this.#scheduled = true;
      queueMicrotask(() => {
        this.#scheduled = false;
        this.#sync();
      });
    }

    /** Whether the definition has a map drawn only from `services`, and there are none. */
    #lacksServices() {
      return drawing.waitsForServices && !this.#services;
    }

    #sync() {
      if (!this.isConnected || this.#lacksServices()) {
        this.#unmount();
        return;
      }
      if (this.#handle !== undefined && !this.#remount) {
        this.#applyBasemap(this.#handle);
        this.#applyPending(this.#handle);
        return;
      }
      this.#remount = false;
      this.#redraw();
    }

    /**
     * Draws the map, again when one is showing. What the page wrote while it
     * showed is a later change, so it applies to the new map too, which may
     * start on the basemap and the view the link or the settings hold.
     */
    #redraw() {
      const showing = this.#handle !== undefined;
      const unreported = this.#unreported;
      const view: ViewParts = {
        ...(unreported && {
          ...unreported.center,
          zoom: unreported.zoom,
          bearing: unreported.bearing,
        }),
        ...(showing ? this.#pending : {}),
      };
      const basemap = showing ? this.#pendingBasemap : undefined;
      this.#unmount();
      this.#mount();
      // Only with a map: a change scheduled without one would draw it again.
      if (this.#handle !== undefined) {
        this.#writeBasemap(basemap);
        this.#moveTo(view);
      }
    }

    #options(): MapCairnOptions {
      const options: {
        -readonly [K in keyof MapCairnOptions]: MapCairnOptions[K];
      } = {};
      if (
        this.#lastView !== undefined ||
        Object.keys(this.#pending).length > 0
      ) {
        options.view = viewFrom(this.#lastView ?? WORLD_VIEW, this.#pending);
      }
      if (this.#services !== undefined) {
        options.services = this.#services;
      }
      if (this.#basemaps !== undefined) {
        options.basemaps = this.#basemaps;
      }
      if (this.#layers !== undefined) {
        options.layers = this.#layers;
      }
      if (this.#languages !== undefined) {
        options.languages = this.#languages;
      }
      if (this.#messageStore !== undefined) {
        options.messageStore = this.#messageStore;
      }
      const { basemap, theme, label, language, tools } = this;
      if (basemap !== undefined) {
        options.basemap = basemap;
      }
      if (theme !== undefined) {
        options.theme = theme;
      }
      if (label !== undefined) {
        options.label = label;
      }
      if (language !== undefined) {
        options.language = language;
      }
      if (tools !== undefined) {
        options.tools = tools;
      }
      return { ...options, ...pageStructure(this), ...this.#words };
    }

    #mount() {
      this.#report(() => {
        this.#handle = drawing.mount(this, this.#options(), {
          brand: this.#brand,
          commands: this.#commands,
        });
        this.#pending = {};
        this.#pendingBasemap = undefined;
        this.#asked = this.#handle.getView();
        this.#forward(this.#handle);
        this.#announceReady(this.#handle);
        this.#stopLayersState = this.#handle.layersState.subscribe(() =>
          this.#layersStateChanged(),
        );
        this.#layersStateChanged();
      });
    }

    #forward(handle: MapHandle) {
      const send = <K extends keyof MapHandleEvents>(type: K) =>
        handle.on(type, (detail) => {
          if (type === "viewChange") {
            this.#asked = detail as ViewState;
            this.#unreported = undefined;
          }
          if (type === "error") {
            console.error((detail as Error).message);
          }
          this.dispatchEvent(
            new CustomEvent(EVENT_NAMES[type], {
              detail,
              bubbles: true,
              composed: true,
            }),
          );
        });
      for (const type of Object.keys(
        EVENT_NAMES,
      ) as (keyof MapHandleEvents)[]) {
        send(type);
      }
    }

    /**
     * Sends `mapcairn-ready` when this map's `ready` resolves, unless the map
     * was drawn again or removed first. A failed start sends only
     * `mapcairn-error`, which the handle reports itself.
     */
    #announceReady(handle: MapHandle) {
      void handle.ready.then(
        () => {
          if (this.#handle === handle) {
            this.dispatchEvent(
              new CustomEvent("mapcairn-ready", {
                bubbles: true,
                composed: true,
              }),
            );
          }
        },
        () => undefined,
      );
    }

    #unmount() {
      const handle = this.#handle;
      if (handle === undefined) {
        return;
      }
      this.#lastView = this.#asked ?? handle.getView();
      this.#asked = undefined;
      this.#unreported = undefined;
      this.#handle = undefined;
      this.#stopLayersState?.();
      this.#stopLayersState = undefined;
      handle.destroy();
      this.#layersStateChanged();
    }

    /**
     * Runs a step that can fail on what the page wrote. A `MapCairnError` is
     * the page's to fix and nobody called, so it is sent as `mapcairn-error`
     * and logged; any other error is not ours to hide.
     */
    #report(step: () => void) {
      try {
        step();
      } catch (error) {
        if (!(error instanceof MapCairnError)) {
          throw error;
        }
        console.error(error.message);
        this.dispatchEvent(
          new CustomEvent("mapcairn-error", {
            detail: error,
            bubbles: true,
            composed: true,
          }),
        );
      }
    }
  }
  Object.defineProperty(
    MapCairnMap,
    drawing.waitsForServices ? SERVICES_ELEMENT_MARKER : ELEMENT_MARKER,
    { value: true },
  );
  return MapCairnMap;
}
