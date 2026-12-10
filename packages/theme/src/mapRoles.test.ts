// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { basemapAreas } from "./basemapAreas";
import {
  compositeOver,
  contrastRatio,
  isInSrgbGamut,
  parseColour,
} from "./contrast";
import { AA_NON_TEXT, AA_TEXT } from "./contrastPairs";
import * as publicApi from "./index";
import {
  accent,
  type ColourRoles,
  colourRoleNames,
  mapInk,
  representativeBackdrops,
  type ThemeName,
  themeValues,
} from "./tokenValues";

const themeNames: readonly ThemeName[] = ["light", "dark"];
const colourSets = ["colour", "opaque", "contrastMore"] as const;

/** The roles added for the map identity and the accent split, in the order they were appended. */
const identityRoles = [
  "accentFill",
  "selectedRow",
  "mapDrawLine",
  "mapDrawFill",
  "mapSelection",
  "mapSelectionFill",
  "mapRoute",
  "mapRouteCasing",
] as const satisfies readonly (keyof ColourRoles)[];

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
  ["white", representativeBackdrops.white],
  ["black", representativeBackdrops.black],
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
const drawnOnHalo: readonly (readonly [
  keyof ColourRoles,
  keyof ColourRoles,
])[] = [
  ["mapDrawLine", "mapHalo"],
  ["mapSelection", "mapHalo"],
  ["mapRoute", "mapRouteCasing"],
];

/** The translucent fills under a drawn shape or a selected area. */
const translucentFills: readonly (keyof ColourRoles)[] = [
  "mapDrawFill",
  "mapSelectionFill",
];

describe("basemap areas", () => {
  it("lists the land and water of every basemap the SDK defines, as opaque hex", () => {
    expect(Object.keys(basemapAreas).sort()).toEqual(
      [
        "bright",
        "colorful",
        "dark",
        "fiord",
        "liberty",
        "osm",
        "positron",
      ].sort(),
    );
    for (const [basemap, fills] of Object.entries(basemapAreas)) {
      expect(Object.keys(fills), basemap).toEqual(
        expect.arrayContaining(["land", "water"]),
      );
    }
    for (const [name, colour] of areas) {
      expect(colour, name).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("starts each light and dark default basemap from the land colour the surfaces are checked over", () => {
    expect(basemapAreas.bright.land).toBe(
      representativeBackdrops.defaultBasemap,
    );
    expect(basemapAreas.fiord.land).toBe(
      representativeBackdrops.defaultDarkBasemap,
    );
  });

  it("measures Fiord's translucent park once, twice, over water, and as its opaque colour", () => {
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

  it("stays out of the public API, so the list can change without a release note", () => {
    expect(publicApi).not.toHaveProperty("basemapAreas");
    expect(publicApi.tokenValues).not.toHaveProperty("basemapAreas");
  });
});

describe("the identity roles", () => {
  it("come after every older role, so the older roles keep their generated names", () => {
    expect(colourRoleNames.slice(-identityRoles.length)).toEqual(identityRoles);
  });

  it.each(themeNames)("stay inside the sRGB gamut in the %s theme", (theme) => {
    for (const set of colourSets) {
      for (const role of identityRoles) {
        expect(
          isInSrgbGamut(themeValues[theme][set][role]),
          `${set} ${role}`,
        ).toBe(true);
      }
    }
    for (const [name, ink] of Object.entries(mapInk)) {
      expect(isInSrgbGamut(ink[theme]), name).toBe(true);
    }
  });
});

describe.each(themeNames)("%s theme map roles", (theme) => {
  describe.each(colourSets)("%s set", (set) => {
    const roles = themeValues[theme][set];

    describe.each(drawnOnHalo)("%s on %s", (mark, halo) => {
      it("separates the mark from its halo by 3:1", () => {
        expect(contrastRatio(roles[mark], roles[halo])).toBeGreaterThanOrEqual(
          AA_NON_TEXT,
        );
      });

      it.each(areas)("shows over %s, by the mark or by its halo", (_, area) => {
        expect(onMap(roles[mark], roles[halo], area)).toBeGreaterThanOrEqual(
          AA_NON_TEXT,
        );
      });
    });

    it("holds a route stop's letter, in the casing colour on the route, to 4.5:1", () => {
      expect(
        contrastRatio(roles.mapRouteCasing, roles.mapRoute),
      ).toBeGreaterThanOrEqual(AA_TEXT);
    });

    it("keeps the fills translucent, so the outline beside them carries the contrast", () => {
      for (const fill of translucentFills) {
        const alpha = parseColour(roles[fill]).a;
        expect(alpha, fill).toBeGreaterThan(0);
        expect(alpha, fill).toBeLessThan(1);
      }
    });
  });
});

describe.each(themeNames)("%s measure ink", (theme) => {
  const ink = mapInk.measure[theme];
  const halo = themeValues[theme].colour.mapHalo;

  it("separates the line from its halo by 3:1", () => {
    expect(contrastRatio(ink, halo)).toBeGreaterThanOrEqual(AA_NON_TEXT);
  });

  it.each(areas)("shows over %s, by the line or by its halo", (_, area) => {
    expect(onMap(ink, halo, area)).toBeGreaterThanOrEqual(AA_NON_TEXT);
  });

  it("holds the distance label, in the halo colour on the ink, to 4.5:1", () => {
    expect(contrastRatio(halo, ink)).toBeGreaterThanOrEqual(AA_TEXT);
  });
});

describe.each(themeNames)("%s draw ink", (theme) => {
  it("is the colour drawn shapes use", () => {
    expect(themeValues[theme].colour.mapDrawLine).toBe(mapInk.draw[theme]);
  });
});

describe.each(themeNames)("%s accent roles", (theme) => {
  describe.each(colourSets)("%s set", (set) => {
    const roles = themeValues[theme][set];

    it("holds the text on a filled control to 4.5:1", () => {
      expect(
        contrastRatio(roles.accentContrast, roles.accentFill),
      ).toBeGreaterThanOrEqual(AA_TEXT);
    });

    it.each(["surface", "surfaceRaised"] as const)(
      "holds a filled control to 3:1 against %s over every backdrop",
      (surface) => {
        for (const [name, backdrop] of Object.entries(
          representativeBackdrops,
        )) {
          const under = compositeOver(roles[surface], backdrop);
          expect(
            contrastRatio(roles.accentFill, under),
            name,
          ).toBeGreaterThanOrEqual(AA_NON_TEXT);
        }
      },
    );

    it.each(["text", "textMuted", "accent"] as const)(
      "holds %s on the selected row to 4.5:1",
      (foreground) => {
        expect(
          contrastRatio(roles[foreground], roles.selectedRow),
        ).toBeGreaterThanOrEqual(AA_TEXT);
      },
    );

    it("holds the control edge on the selected row to 3:1", () => {
      expect(
        contrastRatio(roles.controlBoundary, roles.selectedRow),
      ).toBeGreaterThanOrEqual(AA_NON_TEXT);
    });

    it("keeps the filled control and the selected row opaque", () => {
      expect(parseColour(roles.accentFill).a).toBe(1);
      expect(parseColour(roles.selectedRow).a).toBe(1);
    });
  });
});

describe("the accent split", () => {
  it("changes nothing in the light theme, where one blue already serves every role", () => {
    const light = themeValues.light.colour;
    expect(light.accentFill).toBe(light.accent);
    expect(light.selectedRow).toBe(light.accentTint);
  });

  it("gives the dark theme a stronger filled control than its pale text accent, from the ramp", () => {
    const dark = themeValues.dark.colour;
    expect(dark.accentFill).toBe(accent[500]);
    expect(dark.accentFill).not.toBe(dark.accent);
  });

  it("lifts the dark selected row further off the surface than the chip tint", () => {
    const dark = themeValues.dark.colour;
    const surface = compositeOver(dark.surface, representativeBackdrops.white);
    expect(contrastRatio(dark.selectedRow, surface)).toBeGreaterThan(
      contrastRatio(dark.accentTint, surface),
    );
  });
});
