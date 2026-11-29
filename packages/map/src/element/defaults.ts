// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  BasemapCatalogue,
  LanguageCatalogue,
  LayerCatalogue,
  Services,
  ThemeChoice,
} from "@mapcairn/core";

/**
 * What a map has to work with when it builds its services: its element, what
 * the page gave, and the catalogues settled from the page's plain data and
 * from what its services already offer.
 *
 * @internal
 */
export interface MapServicesInput {
  /** The element that holds the map. */
  readonly element: HTMLElement;
  /** The page's `services`, or an empty object. */
  readonly provided: Partial<Services>;
  /** The basemaps offered. */
  readonly basemaps: BasemapCatalogue;
  /** The layers a person can turn on, empty without the Map options tool. */
  readonly layers: LayerCatalogue;
  /** The languages offered, when there is a choice. */
  readonly languages: LanguageCatalogue | undefined;
  /** The theme the page wrote, or undefined when it wrote none. */
  readonly theme: ThemeChoice | undefined;
  /** The language the page wrote, or null when it wrote none. */
  readonly language: string | null;
}

/**
 * What a definition of the map element brings to a map besides what the page
 * gives: how its services are built, and what the definition is called.
 * `@mapcairn/map` imports no adapter and no browser service, so a caller with
 * defaults of its own passes them to `defineMapCairnElement` and
 * `mountMapCairn`. It is for `@mapcairn/sdk/browser`, and not supported
 * outside it.
 *
 * @internal
 */
export interface MapDefaults {
  /**
   * What the definition is called, such as
   * `"defineMapCairnElement from @mapcairn/map"`. A page that registers one
   * element name through two definitions gets an error that names both.
   */
  readonly definition: string;
  /** Whether the element draws nothing until its `services` is set. */
  readonly waitsForServices: boolean;
  /**
   * The theme choice written to the settings when the element's `theme`
   * attribute is removed from a map that is showing. Nothing is written when
   * left out, so settings that are the host's keep what they hold.
   */
  readonly themeWhenRemoved?: ThemeChoice;
  /**
   * Refuses services the definition cannot draw on, with a `MountMapError`,
   * before anything is built or loaded. Left out when any part of them will
   * do.
   */
  readonly checkProvided?: (provided: Partial<Services>) => void;
  /**
   * The catalogues the page's services already offer. The page may not give
   * one of these again as plain data.
   */
  offeredBy(
    provided: Partial<Services>,
  ): Partial<Pick<Services, "basemaps" | "layers" | "languages">>;
  /**
   * The ports {@link MapDefaults.buildServices} fills with a stand-in for what
   * the page gave: they answer, and nothing happens, so the interface offers
   * nothing that would reach one. Left out when every port does its work.
   */
  readonly standIns?: (
    provided: Partial<Services>,
  ) => ReadonlySet<keyof Services>;
  /** Builds the services one map runs on. `dispose` lets go of what they hold when the map is destroyed. */
  buildServices(input: MapServicesInput): {
    readonly services: Services;
    readonly dispose: () => void;
  };
}
