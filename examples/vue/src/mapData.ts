// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  BasemapDefinition,
  FeedLayerDefinition,
  LayerFeature,
  LayerSource,
  PointStyle,
} from "@mapcairn/sdk/browser";

/**
 * The map's one basemap. Its style is a file on the page's own origin, so the
 * page asks no provider for anything. Point `styleUrl` at your own style to
 * use the app for real; the consumer check answers `/style.json` itself.
 */
export const BASEMAPS: readonly BasemapDefinition[] = [
  {
    id: "example",
    name: "Example",
    source: {
      kind: "vector",
      styleUrl: new URL("/style.json", document.baseURI).href,
    },
    minZoom: 0,
    maxZoom: 22,
    attribution: [],
    appearance: "light",
  },
];

/** The id of {@link CAIRNS_LAYER}. */
export const CAIRNS_LAYER_ID = "example-cairns";

/**
 * The page's one data layer, as plain data. Its feed URL is never requested:
 * {@link LAYER_SOURCE} answers with {@link CAIRN_FEATURES} instead.
 */
export const CAIRNS_LAYER: FeedLayerDefinition<PointStyle> = {
  id: CAIRNS_LAYER_ID,
  name: "Cairns",
  description: "Three made-up cairns, served from memory.",
  group: "Example",
  attribution: [{ text: "Example data", url: "https://example.org/" }],
  controls: [],
  source: {
    kind: "feed",
    url: "https://example.org/cairns.geojson",
    decoder: "geojson",
    fields: { id: "id", title: "properties.name" },
  },
  style: { colour: { kind: "fixed", colour: "vermillion", label: "Cairn" } },
  card: { title: "{title}", lines: [] },
  list: {
    secondary: "Made-up cairn",
    sorts: [{ id: "name", label: "Name", field: "title", direction: "asc" }],
  },
  emptyText: "No cairns to show.",
};

/** The layers the map offers. */
export const LAYERS: readonly FeedLayerDefinition<PointStyle>[] = [
  CAIRNS_LAYER,
];

const CAIRN_FEATURES: readonly LayerFeature[] = [
  {
    id: "north",
    geometry: { type: "Point", coordinates: [-3.7, 57.1] },
    fields: { title: "North cairn" },
  },
  {
    id: "summit",
    geometry: { type: "Point", coordinates: [-3.65, 57.0] },
    fields: { title: "Summit cairn" },
  },
];

/** Answers a layer's load from memory, and finds nothing at a tap. */
export const LAYER_SOURCE: LayerSource = {
  load: () => Promise.resolve(CAIRN_FEATURES),
  loadDetail: () => Promise.resolve([]),
  identify: () => Promise.resolve([]),
};
