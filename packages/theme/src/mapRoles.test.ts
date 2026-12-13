// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

import { describe, expect, it } from "vitest";
import {
  compositeOver,
  contrastRatio,
  isInSrgbGamut,
  parseColour,
} from "./contrast";
import { AA_NON_TEXT, AA_TEXT } from "./contrastPairs";
import * as publicApi from "./index";
import type { ThemeName } from "./names";
import {
  accent,
  type ColourRoles,
  colourRoleNames,
  representativeBackdrops,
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
 * The backdrops every map mark is checked over here. The sweep over every
 * area of every basemap is in the identity workbench's tests
 * (`packages/map/stories/foundations/basemapAreas.test.ts`).
 */
const backdrops = Object.entries(representativeBackdrops);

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
  });

  it("add only roles to the public API, with no proposal data beside them", () => {
    expect(publicApi.tokenValues).not.toHaveProperty("mapInk");
    expect(publicApi.tokenValues).not.toHaveProperty("basemapAreas");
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

      it.each(backdrops)(
        "shows over %s, by the mark or by its halo",
        (_, backdrop) => {
          expect(
            onMap(roles[mark], roles[halo], backdrop),
          ).toBeGreaterThanOrEqual(AA_NON_TEXT);
        },
      );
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
  it.each(colourSets)(
    "changes nothing in the light %s set, where one blue already serves every role",
    (set) => {
      const light = themeValues.light[set];
      expect(light.accentFill).toBe(light.accent);
      expect(light.selectedRow).toBe(light.accentTint);
    },
  );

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
