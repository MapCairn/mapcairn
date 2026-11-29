// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { MAP_SHAPE_ATTRIBUTE } from "@mapcairn/core";
import { tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/**
 * The server-rendered stand-in for the map: the map's own background colour,
 * filling the page, so nothing shifts or flashes when the map mounts. When
 * the pre-paint script has found a stored globe, it is the colour of the
 * space around the globe instead, as the map region will be.
 */
export const mapPlaceholder = style({
  display: "block",
  gridArea: "1 / 1",
  width: "100%",
  height: "100%",
  backgroundColor: tokens.color.mapBackground,
  selectors: {
    [`:root[${MAP_SHAPE_ATTRIBUTE}="globe"] &`]: {
      backgroundColor: tokens.color.mapGlobeSpace,
    },
  },
  "@media": {
    // The notice that the map needs scripts sits in the middle of the placeholder.
    "(scripting: none)": { display: "grid", placeItems: "center" },
  },
});

/**
 * Holds the map element and, until it is drawn, the placeholder over it: one
 * cell of a grid, so the placeholder fills the box the map will, and the page
 * never shifts when the map takes its place.
 */
export const mapStage = style({
  display: "grid",
  width: "100%",
  height: "100%",
});

/** The `<mapcairn-map>` element, which the host gives the box the map fills. */
export const mapElement = style({
  display: "block",
  gridArea: "1 / 1",
  minWidth: 0,
  minHeight: 0,
});

/**
 * Wraps the placeholder's loading text and decorative chrome. It takes no box
 * of its own, so the skeleton lays out as if it were the placeholder's child.
 * Where scripts do not run the map never loads and the controls never come
 * alive, so neither the text nor the controls are drawn.
 */
export const placeholderChrome = style({
  display: "contents",
  "@media": {
    "(scripting: none)": { display: "none" },
  },
});

/**
 * Hides the skip link where scripts do not run: it leads to a map that will
 * not start. The doubled class outranks the link's own rules whatever order
 * the stylesheets load in.
 */
export const hiddenWithoutScripts = style({
  "@media": {
    "(scripting: none)": {
      selectors: { "&&": { display: "none" } },
    },
  },
});
