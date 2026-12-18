// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createDecoderRegistry,
  createFakeServices,
  createFormatterRegistry,
  createMemoryFeatureSelection,
  createRuntimeLayerCatalogue,
  type ResolvedTheme,
  type RuntimeLayerCatalogue,
  type Services,
  type SkippedDefinition,
  THEME_ATTRIBUTE,
  type ThemeSource,
} from "@mapcairn/core";
import { CAIRN_FEATURES, CAIRNS_LAYER } from "./cairnsLayer";
import { mapServerLayers } from "./mapServerLayers";
import {
  createPlacesFetch,
  PlaceSearchProvider,
  PlaceSuggestionProvider,
} from "./placeSearch";
import { SAMPLE_PLACES } from "./samplePlaces";
import {
  SAMPLE_SERVER_FEATURES,
  SAMPLE_SERVER_LAYERS,
} from "./sampleServerLayers";

/**
 * A {@link ThemeSource} that writes the resolved theme onto the page, so the
 * theme chosen in Settings takes effect. It reports a light system theme:
 * following the system's preference needs `matchMedia`, which belongs in a
 * host's own adapter.
 */
export class PageThemeSource implements ThemeSource {
  getSystemTheme(): ResolvedTheme {
    return "light";
  }

  subscribe(): () => void {
    return () => undefined;
  }

  apply(theme: ResolvedTheme): void {
    document.documentElement.setAttribute(THEME_ATTRIBUTE, theme);
  }
}

/**
 * Says, in the console, which layer was left out and why: one line for each,
 * with the path of every problem. A layer with no id, or one whose id is
 * empty, is named "(no id)". A host would send these to its own log.
 */
export function logSkippedLayers(skipped: readonly SkippedDefinition[]): void {
  for (const { id, problems } of skipped) {
    const name = id === undefined || id === "" ? "(no id)" : id;
    console.warn(`Layer ${name} was left out: ${problems.join("; ")}`);
  }
}

/**
 * The tile placeholders the layers of this page are written for: a tile's
 * zoom, column and row, and its box for a WMS. A host reads them from the map
 * adapter it draws with (`MapAdapter.urlPlaceholders`). This page draws with
 * the SDK's fakes, which fill fewer, so it names the MapLibre adapter's four.
 */
export const EXAMPLE_URL_PLACEHOLDERS: readonly string[] = [
  "z",
  "x",
  "y",
  "bbox-epsg-3857",
];

/**
 * The example's layers, supplied as a host with a server of its own would
 * supply them: a runtime catalogue whose `load` returns one layer written
 * by hand and the layers `mapServerLayers` makes from what the sample server
 * says about them. `load` never requests anything. The catalogue validates
 * each definition alone, so the layer the mapper cannot map is skipped and
 * `onSkipped` is told why.
 */
export function createExampleCatalogue(
  onSkipped: (skipped: readonly SkippedDefinition[]) => void,
): RuntimeLayerCatalogue {
  return createRuntimeLayerCatalogue({
    load: () =>
      Promise.resolve([CAIRNS_LAYER, ...mapServerLayers(SAMPLE_SERVER_LAYERS)]),
    options: {
      decoders: createDecoderRegistry(),
      formatters: createFormatterRegistry(),
      urlPlaceholders: EXAMPLE_URL_PLACEHOLDERS,
    },
    onSkipped,
  });
}

/**
 * The services the example runs on: the SDK's fakes, so nothing is requested
 * and no map engine is loaded, with the layers of {@link createExampleCatalogue},
 * a theme source that reaches the page, and a search provider and a suggestion
 * provider of its own (`placeSearch.ts`) over a few invented places held in
 * memory. They run their real request and mapping code against a local
 * `fetch`, so the search pill, suggestions and fly-to work with no service. Its
 * store of selected features is the SDK's in-memory one,
 * `createMemoryFeatureSelection()`; the reference site supplies none. It offers the
 * SDK's built-in basemaps as they are: they name no preview image, so the
 * picker shows each one's plain swatch.
 */
export function createExampleServices(): Services {
  const placesFetch = createPlacesFetch(SAMPLE_PLACES);
  const services = createFakeServices({
    theme: new PageThemeSource(),
    layers: createExampleCatalogue(logSkippedLayers),
    routing: undefined,
    search: new PlaceSearchProvider({ fetch: placesFetch }),
    selection: createMemoryFeatureSelection(),
    suggestions: new PlaceSuggestionProvider({ fetch: placesFetch }),
  });
  services.fakes.layerSource.setFeatures(CAIRNS_LAYER.id, CAIRN_FEATURES);
  for (const [id, features] of Object.entries(SAMPLE_SERVER_FEATURES)) {
    services.fakes.layerSource.setFeatures(id, features);
  }
  return services;
}
