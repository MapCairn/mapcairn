// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapCommandGroup } from "@mapcairn/core";

/**
 * The groups the SDK's own commands are listed under, in the order they show.
 * A host command that names one of these ids joins it and takes this title and
 * order; the titles reuse the words of the controls the commands mirror.
 */

/** Opening the tools and Locate me. */
export const TOOLS_GROUP: MapCommandGroup = {
  id: "tools",
  title: "palette.group.tools",
  order: 0,
};

/** One command for each data layer. */
export const LAYERS_GROUP: MapCommandGroup = {
  id: "layers",
  title: "layers.title",
  order: 1,
};

/** One command for each basemap. */
export const MAP_STYLE_GROUP: MapCommandGroup = {
  id: "map-style",
  title: "panels.mapStyle.title",
  order: 2,
};

/** Light, Dark and System. */
export const THEME_GROUP: MapCommandGroup = {
  id: "theme",
  title: "settings.theme.label",
  order: 3,
};

/** Metric and Imperial. */
export const UNITS_GROUP: MapCommandGroup = {
  id: "units",
  title: "settings.units.label",
  order: 4,
};

/** Flat and Globe. */
export const MAP_SHAPE_GROUP: MapCommandGroup = {
  id: "map-shape",
  title: "settings.mapShape.label",
  order: 5,
};

/** One command for each finished drawn shape. */
export const SHAPES_GROUP: MapCommandGroup = {
  id: "shapes",
  title: "panels.shapes.title",
  order: 6,
};
