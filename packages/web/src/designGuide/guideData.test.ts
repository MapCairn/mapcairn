// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { compositeOver, contrastRatio, tokenValues } from "@mapcairn/theme";
import { describe, expect, it } from "vitest";
import { APP_ICONS, appIconPath } from "./appIcons";
import {
  CONTRAST_PAIRS,
  colourRoleRows,
  contrastRows,
  formatRatio,
  measurePair,
  ROLE_PAIRS,
} from "./guideData";
import { litIconNames } from "./litMirroringFaults";

const { themeValues, representativeBackdrops, colourRoleNames } = tokenValues;

describe("contrastRows", () => {
  it("measures every pair in both themes and none fails AA", () => {
    const rows = contrastRows();
    expect(rows).toHaveLength(CONTRAST_PAIRS.length);
    for (const row of rows) {
      expect(row.light.passes, `${row.label} light`).toBe(true);
      expect(row.dark.passes, `${row.label} dark`).toBe(true);
    }
  });

  it("asks 4.5:1 of text and 3:1 of everything else", () => {
    for (const pair of CONTRAST_PAIRS) {
      expect(pair.minimum).toBe(pair.kind === "text" ? 4.5 : 3);
    }
  });

  it("takes the worst of white, black and Fiord's land under a translucent surface", () => {
    const pair = CONTRAST_PAIRS.find((entry) => entry.id === "text-surface");
    expect(pair).toBeDefined();
    if (!pair) {
      return;
    }
    const roles = themeValues.light.colour;
    const over = (backdrop: string) => {
      const under = compositeOver(roles.surface, backdrop);
      return contrastRatio(compositeOver(roles.text, under), under);
    };
    const worst = Math.min(
      over(representativeBackdrops.white),
      over(representativeBackdrops.black),
      over(representativeBackdrops.defaultDarkBasemap),
    );
    expect(measurePair(pair, roles)).toBeCloseTo(worst, 6);
    expect(worst).toBeLessThan(over(representativeBackdrops.white));
  });

  it("measures map overlays against every representative basemap, by the mark or by its halo", () => {
    const pair = CONTRAST_PAIRS.find((entry) => entry.id === "pin-basemap");
    expect(pair?.background).toBe("basemaps");
    if (!pair) {
      return;
    }
    const roles = themeValues.light.colour;
    const worst = Math.min(
      ...Object.values(representativeBackdrops).map((backdrop) =>
        Math.max(
          contrastRatio(roles.mapPin, backdrop),
          Math.min(
            contrastRatio(roles.mapHalo, backdrop),
            contrastRatio(roles.mapPin, roles.mapHalo),
          ),
        ),
      ),
    );
    expect(measurePair(pair, roles)).toBeCloseTo(worst, 6);
    // Fiord is the backdrop the mark alone cannot clear, so the halo carries it.
    expect(
      contrastRatio(roles.mapPin, representativeBackdrops.defaultDarkBasemap),
    ).toBeLessThan(pair.minimum);
    expect(measurePair(pair, roles)).toBeGreaterThanOrEqual(pair.minimum);
  });

  it("measures the route over every representative basemap on its own casing, not on the overlay halo", () => {
    const pair = CONTRAST_PAIRS.find((entry) => entry.id === "route-basemap");
    if (!pair) {
      throw new Error("missing pair");
    }
    expect(pair.halo).toBe("mapRouteCasing");
    const roles = {
      ...themeValues.dark.colour,
      mapHalo: representativeBackdrops.defaultDarkBasemap,
    };
    const worst = Math.min(
      ...Object.values(representativeBackdrops).map((backdrop) =>
        Math.max(
          contrastRatio(roles.mapRoute, backdrop),
          Math.min(
            contrastRatio(roles.mapRouteCasing, backdrop),
            contrastRatio(roles.mapRoute, roles.mapRouteCasing),
          ),
        ),
      ),
    );
    expect(measurePair(pair, roles)).toBeCloseTo(worst, 6);
  });

  it("gives halo credit only to a mark that is drawn on a halo", () => {
    const pair = CONTRAST_PAIRS.find((entry) => entry.id === "pin-basemap");
    if (!pair) {
      throw new Error("missing pair");
    }
    const roles = themeValues.light.colour;
    expect(pair.drawnWithHalo).toBe(true);
    expect(measurePair({ ...pair, drawnWithHalo: false }, roles)).toBeLessThan(
      pair.minimum,
    );
    expect(measurePair(pair, roles)).toBeGreaterThanOrEqual(pair.minimum);
  });

  it("lists the pin and the accuracy outline as drawn on a halo", () => {
    for (const id of ["pin-basemap", "accuracy-basemap"]) {
      expect(
        CONTRAST_PAIRS.find((entry) => entry.id === id)?.drawnWithHalo,
      ).toBe(true);
    }
  });

  it("reports a failure when a pair is below its minimum", () => {
    const pair = CONTRAST_PAIRS.find((entry) => entry.id === "text-surface");
    if (!pair) {
      throw new Error("missing pair");
    }
    const roles = { ...themeValues.light.colour, text: "#ffffff" };
    expect(measurePair(pair, roles)).toBeLessThan(pair.minimum);
  });
});

describe("formatRatio", () => {
  it("rounds down to two places so a near miss never reads as a pass", () => {
    expect(formatRatio(4.4999)).toBe("4.49:1");
    expect(formatRatio(21)).toBe("21.00:1");
  });
});

describe("colourRoleRows", () => {
  it("lists every colour role with its light and dark hex", () => {
    const rows = colourRoleRows();
    expect(rows.map((row) => row.role)).toEqual([...colourRoleNames]);
    for (const row of rows) {
      expect(row.lightHex).toMatch(/^#[0-9a-f]{6}([0-9a-f]{2})?$/);
      expect(row.darkHex).toMatch(/^#[0-9a-f]{6}([0-9a-f]{2})?$/);
    }
  });

  it("gives each role a measured pair or a reason it has none", () => {
    for (const row of colourRoleRows()) {
      const entry = ROLE_PAIRS[row.role];
      if (typeof entry === "string") {
        expect(CONTRAST_PAIRS.some((pair) => pair.id === entry)).toBe(true);
        expect(row.pair?.id).toBe(entry);
      } else {
        expect(entry.exempt.length).toBeGreaterThan(0);
        expect(row.pair).toBeUndefined();
      }
    }
  });
});

/** The icon names the app's sources use as generated icon constants, outside the style guide and tests. */
function usedIconNames(): string[] {
  const roots = [
    path.join(__dirname, "../../../map/src"),
    path.join(__dirname, ".."),
  ];
  const names = new Set<string>();
  for (const root of roots) {
    for (const entry of readdirSync(root, { recursive: true })) {
      const file = String(entry);
      if (
        !/\.tsx?$/.test(file) ||
        /\.(test|spec)\.tsx?$/.test(file) ||
        file.endsWith("icons.generated.ts") ||
        file.split(path.sep).includes("designGuide")
      ) {
        continue;
      }
      for (const name of litIconNames(
        readFileSync(path.join(root, file), "utf8"),
      )) {
        names.add(name);
      }
    }
  }
  return [...names].filter((name) => !name.endsWith("Fill")).sort();
}

describe("APP_ICONS", () => {
  it("is exactly the set of regular-weight Phosphor icons the app draws", () => {
    const names = usedIconNames();
    expect(names.length).toBeGreaterThan(10);
    expect(Object.keys(APP_ICONS).sort()).toEqual(names);
  });

  it("gives the path of a named icon and refuses a name the app does not use", () => {
    expect(appIconPath("Check")).toBe(APP_ICONS.Check);
    expect(() => appIconPath("Nonexistent")).toThrow(
      /no icon named Nonexistent/,
    );
  });
});
