// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * The area colours of the basemaps the SDK defines: land, water and common
 * land cover of each. The map roles are measured over every one
 * (`mapRoles.test.ts`) and the identity workbench draws them (Foundations,
 * "Identity (proposal)"). The vector basemaps' values are the fill colours of
 * their style documents (OpenFreeMap, and VersaTiles for Colorful); `osm` is
 * the OpenStreetMap standard raster layer. Plain hex, as the styles write
 * them, with a translucent fill flattened over the area it covers.
 *
 * Internal: `index.ts` does not export it, so the list can grow or change
 * with a style without touching the public API.
 *
 * Only areas are judged. Thin road lines a mark crosses are not areas. Fiord's
 * `landuse_residential` fill (a light grey) is left out: its filter reads a
 * `subclass` field that the OpenMapTiles `landuse` layer does not carry, so it
 * draws nothing.
 */
export const basemapAreas = {
  bright: {
    land: "#f8f4f0",
    water: "#aecfe2",
    park: "#d8e8c8",
    sand: "#f5eebc",
  },
  liberty: {
    land: "#f8f4f0",
    water: "#9ebdff",
    grass: "#b0d59a",
    wood: "#c3e8aa",
    building: "#dcd9d6",
  },
  colorful: {
    land: "#f8f4f0",
    water: "#bfd9f2",
    forest: "#cbe5b8",
    garden: "#cdd9a9",
    waste: "#dbd6bd",
    /** The red danger-area fill (`site-dangerarea`, 0.302 opaque) over the land. */
    dangerArea: "#faaaa8",
  },
  positron: { land: "#f2f3f0", water: "#c2c8ca", park: "#e6e9e5" },
  osm: {
    land: "#f2efe9",
    water: "#aad3df",
    forest: "#add19e",
    residential: "#e0dfdf",
    industrial: "#ebdbe8",
  },
  fiord: {
    land: "#45516e",
    water: "#38435c",
    /**
     * The park layer's own colour, opaque. The style draws it at 0.3 opacity,
     * so overlapping parks approach this value; it is the bound for any stack.
     */
    park: "#4a5c68",
    /** One park layer over the land. */
    parkOnce: "#47546c",
    /** Two overlapping park layers over the land. */
    parkTwice: "#48566b",
    /** One park layer over water. */
    parkOnWater: "#3d4b60",
    /** The wood fill (0.57 opaque) over the land. */
    wood: "#444b60",
  },
  dark: { land: "#0c0c0c", water: "#1b1b1d", wood: "#202020" },
} as const satisfies Record<
  string,
  { land: string; water: string } & Record<string, string>
>;
