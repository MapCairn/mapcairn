// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { contrastRatio, tokenValues } from "@mapcairn/theme";
import { describe, expect, it } from "vitest";
import { CONTRAST_PAIRS, contrastRows, ratio } from "./colour";
import * as foundations from "./Foundations.stories";
import { ICON_NAMES, iconName } from "./icons";

/** The stories' names, in the order the sidebar lists them. */
const STORY_NAMES = Object.keys(foundations).filter((key) => key !== "default");

describe("the foundations pages", () => {
  it.each(STORY_NAMES)(
    "draws %s as a main landmark with one h1, an introduction and no empty table cell",
    (name) => {
      const stories = foundations as unknown as Record<
        string,
        { render: () => HTMLElement }
      >;
      const page = stories[name]?.render();
      if (page === undefined) {
        throw new Error(`No story named ${name}.`);
      }
      expect(page.tagName).toBe("MAIN");
      expect(page.querySelectorAll("h1")).toHaveLength(1);
      expect(page.querySelector("h1 + p")?.textContent?.length).toBeGreaterThan(
        0,
      );
      for (const table of page.querySelectorAll("table")) {
        expect(table.querySelector("caption")).not.toBeNull();
        expect(table.querySelectorAll("thead th").length).toBeGreaterThan(0);
      }
      for (const cell of page.querySelectorAll("td")) {
        expect(
          cell.textContent?.trim() || cell.querySelector("svg, [data-sample]"),
        ).toBeTruthy();
      }
    },
  );
});

describe("the colour contrast table", () => {
  it("measures a pair with the theme package's own contrast maths", () => {
    const { colour } = tokenValues.themeValues.light;
    expect(ratio("light", "text", "pageBackground")).toBeCloseTo(
      contrastRatio(colour.text, colour.pageBackground),
      10,
    );
  });

  it("flattens a translucent surface over the theme's default basemap before measuring", () => {
    const { colour } = tokenValues.themeValues.dark;
    const flat = ratio("dark", "text", "surface");
    expect(flat).not.toBeCloseTo(
      contrastRatio(colour.text, colour.pageBackground),
      3,
    );
    expect(flat).toBeGreaterThan(4.5);
  });

  it("lists a row for every pair, each meeting the ratio it names in both themes", () => {
    const rows = contrastRows();
    expect(rows).toHaveLength(CONTRAST_PAIRS.length);
    for (const row of rows) {
      expect(row.required).toBe(row.kind === "text" ? 4.5 : 3);
      for (const theme of ["light", "dark"] as const) {
        expect(
          row.ratios[theme],
          `${row.foreground} on ${row.background}, ${theme}`,
        ).toBeGreaterThanOrEqual(row.required);
      }
    }
  });
});

describe("the icon names", () => {
  it("turns an export name into the Phosphor name", () => {
    expect(iconName("ARROW_U_UP_LEFT_ICON")).toBe("arrow-u-up-left");
    expect(iconName("X_ICON")).toBe("x");
  });

  it("lists every icon the package draws, once, in alphabetical order", () => {
    expect(new Set(ICON_NAMES).size).toBe(ICON_NAMES.length);
    expect(ICON_NAMES).toEqual([...ICON_NAMES].sort());
    expect(ICON_NAMES).toContain("magnifying-glass");
  });
});
