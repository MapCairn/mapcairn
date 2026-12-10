// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  BASEMAPS,
  DEFAULT_BASEMAP_BACKGROUND,
  DEFAULT_DARK_BASEMAP_BACKGROUND,
  getBasemap,
} from "@mapcairn/core";
import {
  contrastRatio,
  parseColour,
  type ThemeName,
  tokenValues,
} from "@mapcairn/theme";
import { describe, expect, it } from "vitest";
import { basemapAreas } from "./identityProposal";

/** WCAG 2.2 AA for a graphic object and for text. */
const AA_NON_TEXT = 3;
const AA_TEXT = 4.5;

const themeNames: readonly ThemeName[] = ["light", "dark"];
const colourSets = ["colour", "opaque", "contrastMore"] as const;

/**
 * Every area of every basemap, as `basemap.area` and its colour, and pure
 * white and black, which stand in for any map a host adds.
 */
const areas: readonly (readonly [string, string])[] = [
  ...Object.entries(basemapAreas).flatMap(([basemap, fills]) =>
    Object.entries(fills).map(
      ([area, colour]) => [`${basemap}.${area}`, colour] as const,
    ),
  ),
  ["white", tokenValues.representativeBackdrops.white],
  ["black", tokenValues.representativeBackdrops.black],
];

/**
 * The contrast a line or mark drawn on a halo has over a map area: by itself,
 * or by its halo clearing 3:1 against the area while the mark clears 3:1
 * against the halo.
 */
function onMap(mark: string, halo: string, area: string): number {
  const direct = contrastRatio(mark, area);
  const byHalo = Math.min(contrastRatio(halo, area), contrastRatio(mark, halo));
  return Math.max(direct, byHalo);
}

/** The roles the map draws as lines or marks, with the halo each is drawn on. */
const drawnOnHalo = [
  ["mapPin", "mapHalo"],
  ["mapAccuracy", "mapHalo"],
  ["mapMeasureLine", "mapHalo"],
  ["mapDrawLine", "mapHalo"],
  ["mapSelection", "mapHalo"],
  ["mapRoute", "mapRouteCasing"],
] as const;

/**
 * The translucent fills, each with the line that outlines it. A fill is never
 * judged against the map: the outline beside it carries 3:1.
 */
const filledBy = [
  ["mapMeasureFill", "mapMeasureLine"],
  ["mapDrawFill", "mapDrawLine"],
  ["mapSelectionFill", "mapSelection"],
] as const;

describe("the basemap areas", () => {
  it("cover every basemap the SDK defines, and no other", () => {
    expect(Object.keys(basemapAreas).sort()).toEqual(
      BASEMAPS.map((basemap) => basemap.id).sort(),
    );
  });

  it("start from the land colour core records for each basemap", () => {
    expect(basemapAreas.bright.land).toBe(DEFAULT_BASEMAP_BACKGROUND);
    expect(basemapAreas.liberty.land).toBe(DEFAULT_BASEMAP_BACKGROUND);
    expect(basemapAreas.colorful.land).toBe(DEFAULT_BASEMAP_BACKGROUND);
    expect(basemapAreas.fiord.land).toBe(DEFAULT_DARK_BASEMAP_BACKGROUND);
    expect(basemapAreas.dark.land).toBe(getBasemap("dark")?.swatch);
  });

  it("list land and water for each basemap, as opaque hex", () => {
    for (const [basemap, fills] of Object.entries(basemapAreas)) {
      expect(Object.keys(fills), basemap).toEqual(
        expect.arrayContaining(["land", "water"]),
      );
    }
    for (const [name, colour] of areas) {
      expect(colour, name).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("measure Fiord's translucent park once, twice, over water, and as its opaque colour", () => {
    expect(Object.keys(basemapAreas.fiord)).toEqual(
      expect.arrayContaining([
        "park",
        "parkOnce",
        "parkTwice",
        "parkOnWater",
        "wood",
      ]),
    );
  });
});

describe.each(themeNames)("%s theme map roles over every area", (theme) => {
  describe.each(colourSets)("%s set", (set) => {
    const roles = tokenValues.themeValues[theme][set];

    describe.each(drawnOnHalo)("%s on %s", (mark, halo) => {
      it.each(areas)("shows over %s, by the mark or by its halo", (_, area) => {
        expect(onMap(roles[mark], roles[halo], area)).toBeGreaterThanOrEqual(
          AA_NON_TEXT,
        );
      });
    });
  });
});

describe.each(themeNames)("%s theme fills", (theme) => {
  describe.each(colourSets)("%s set", (set) => {
    const roles = tokenValues.themeValues[theme][set];

    describe.each(filledBy)("%s outlined by %s", (fill, line) => {
      it("stays translucent, so the map shows through", () => {
        const { a } = parseColour(roles[fill]);
        expect(a).toBeGreaterThan(0);
        expect(a).toBeLessThan(1);
      });

      it("is outlined by a line that shows over every area", () => {
        for (const [name, area] of areas) {
          expect(
            onMap(roles[line], roles.mapHalo, area),
            name,
          ).toBeGreaterThanOrEqual(AA_NON_TEXT);
        }
      });
    });

    it("holds a measure label, in the halo colour on the ink, to 4.5:1", () => {
      expect(
        contrastRatio(roles.mapHalo, roles.mapMeasureLine),
      ).toBeGreaterThanOrEqual(AA_TEXT);
    });
  });
});

/**
 * The travel-time area's edge is the route's pair, `mapRoute` on a
 * `mapRouteCasing` round it, so its outline separates the area from the map
 * outside it as the route does. The tint inside is not a boundary and is not
 * judged.
 */
describe.each(themeNames)("%s travel-time area", (theme) => {
  const { mapRoute, mapRouteCasing } = tokenValues.themeValues[theme].colour;

  it.each(areas)("shows its cased edge over %s", (_, area) => {
    expect(onMap(mapRoute, mapRouteCasing, area)).toBeGreaterThanOrEqual(
      AA_NON_TEXT,
    );
  });
});
