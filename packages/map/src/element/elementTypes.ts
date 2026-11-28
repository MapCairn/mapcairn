// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  BasemapDefinition,
  LatLng,
  MapEngineError,
  MapFeatureTap,
  Services,
  ThemeChoice,
  ViewState,
} from "@mapcairn/core";
import type { MountMapError } from "./MountMapError";
import type { MapCairnOptions, MapHandle, MountLanguage } from "./types";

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
  "mapcairn-feature-tap": CustomEvent<MapFeatureTap>;
  /**
   * Something went wrong: `detail` is a `MountMapError` when the map could not
   * be drawn from what the element was given, and a `MapEngineError` when the
   * engine failed.
   */
  "mapcairn-error": CustomEvent<MapEngineError | MountMapError>;
}

/**
 * The `<mapcairn-map>` element as `defineMapCairnElement` defines it. It draws
 * nothing until `services` is set. Attributes set the starting view, `basemap`
 * and `theme`, and the properties take what an attribute cannot hold. Give the
 * element a height in CSS.
 *
 * `latitude`, `longitude`, `zoom`, `bearing`, `basemap` and `theme` change a
 * map that is showing. `label`, `language` and `tools`, and each of `services`,
 * `basemaps`, `layers` and `languages`, draw the map again when they change,
 * which resets what the map alone holds, such as a measurement and the pin. A
 * view or a `basemap` written in the same tick applies to the new map. For the
 * rest it reads the link and the saved choices in `services` again, so a `url`
 * that delays its writes can start it on the view and the basemap the link
 * last held, even over an earlier change by the page. A new object with the
 * same data is not a change, but keep objects the same from one render to the
 * next where you can. Load the element before the page sets an object on it, because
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
   * The basemaps offered, as plain definitions. They are given once: leave
   * this unset when `services` has `basemaps`. Setting it draws the map again.
   */
  basemaps: readonly BasemapDefinition[] | undefined;
  /**
   * The layers a person can turn on, as definitions or a function that loads
   * them. They are given once: leave this unset unless `services.layers` is
   * `emptyLayerCatalogue` itself, as any other catalogue counts as given, an
   * empty one included. Setting it draws the map again.
   */
  layers: MapCairnOptions["layers"];
  /**
   * Languages to offer besides English. They are given once: leave this unset
   * when `services` has `languages`. Setting it draws the map again.
   */
  languages: readonly MountLanguage[] | undefined;
  /**
   * The view the map shows, or the one it last showed. Setting it moves the
   * map, and the latest of this and the `latitude`, `longitude`, `zoom` and
   * `bearing` attributes wins. Nothing is written back to an attribute.
   */
  view: ViewState | undefined;
  /** The map's handle, once it is drawn: `undefined` before and after. */
  readonly map: MapHandle | undefined;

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

/** The class `defineMapCairnElement` registers. */
export type MapCairnMapElementClass = new () => MapCairnMapElement;

/** How the element draws its map: `mountMapCairn` over some defaults, or a stand-in in a test. */
export type ElementMount = (
  element: HTMLElement,
  options: MapCairnOptions,
) => MapHandle;

/** What the element class is made over. */
export interface ElementDrawing {
  /** What the definition is called: see `MapDefaults.definition`. */
  readonly definition: string;
  /** Whether the element draws nothing until its `services` is set. */
  readonly waitsForServices: boolean;
  /** See `MapDefaults.themeWhenRemoved`. */
  readonly themeWhenRemoved?: ThemeChoice | undefined;
  readonly mount: ElementMount;
}
