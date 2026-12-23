// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LayerDefinition } from "@mapcairn/core";

/*
 * Layers for the scripted catalog specs, as data. Each one reads the USGS
 * earthquake feed, an origin the production policy allows and
 * `mockLayerProviders` answers, so turning one on requests nothing real.
 */

/** The feed every catalog layer reads, which `mockLayerProviders` answers. */
const FEED_URL =
  "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson";

/** A feed layer with this id and name, in a group of its own. */
export function catalogLayer(
  id: string,
  name: string,
  group: string,
  extraFields: Record<string, string> = {},
): LayerDefinition {
  return {
    id,
    name,
    description: `${name}, from a scripted catalog.`,
    group,
    attribution: [{ text: "Credit: U.S. Geological Survey" }],
    controls: [],
    source: {
      kind: "feed",
      url: FEED_URL,
      decoder: "geojson",
      fields: { id: "id", title: "properties.title", ...extraFields },
    },
    style: { color: { kind: "fixed", color: "blue", label: name } },
    card: { title: "{title}", lines: [] },
    list: {
      secondary: name,
      sorts: [{ id: "name", label: "Name", field: "title", direction: "asc" }],
    },
    emptyText: "Nothing here.",
  };
}

/** Two layers in two groups, which a scripted catalog offers. */
export const RAINFALL = catalogLayer("catalog-rain", "Rainfall", "Weather");
export const WINDS = catalogLayer("catalog-wind", "Winds", "Weather");
export const QUAKES = catalogLayer("catalog-quakes", "Quakes", "Hazards");

/**
 * A layer whose definition allows saving its features, so the specs for
 * saving do not depend on which shipped layers a provider's terms allow.
 */
export const SAVEABLE: LayerDefinition = {
  ...catalogLayer("catalog-save", "Saveable", "Hazards", {
    mag: "properties.mag",
  }),
  saveFeatures: true,
};

/** A definition no catalog accepts, which is skipped and counted. */
export const BROKEN: object = { id: "catalog-broken" };
