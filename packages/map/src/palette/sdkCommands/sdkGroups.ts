// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { PaletteGroup } from "@mapcairn/core";

/**
 * The groups the SDK's own commands are listed under, in the order they show.
 * A host command that names one of these ids joins it and takes this title and
 * order; the titles reuse the words of the controls the commands mirror.
 */

/** Opening the tools and Locate me. */
export const TOOLS_GROUP: PaletteGroup = {
  id: "tools",
  title: "palette.group.tools",
  order: 0,
};

/** One command for each data layer. */
export const LAYERS_GROUP: PaletteGroup = {
  id: "layers",
  title: "layers.title",
  order: 1,
};

/** One command for each basemap. */
export const MAP_STYLE_GROUP: PaletteGroup = {
  id: "map-style",
  title: "panels.mapStyle.title",
  order: 2,
};

/** Light, Dark and System. */
export const THEME_GROUP: PaletteGroup = {
  id: "theme",
  title: "settings.theme.label",
  order: 3,
};

/** Metric and Imperial. */
export const UNITS_GROUP: PaletteGroup = {
  id: "units",
  title: "settings.units.label",
  order: 4,
};

/** Flat and Globe. */
export const MAP_SHAPE_GROUP: PaletteGroup = {
  id: "map-shape",
  title: "settings.mapShape.label",
  order: 5,
};

/** One command for each finished drawn shape. */
export const SHAPES_GROUP: PaletteGroup = {
  id: "shapes",
  title: "tools.draw.shapesLabel",
  order: 6,
};
