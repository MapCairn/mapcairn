// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  checkThemeContrast,
  contrastRatio,
  tokenValues,
} from "@mapcairn/theme";
import { describe, expect, it } from "vitest";
import * as overlays from "../../src/host/overlays/overlays.css";
import * as layers from "../../src/layers/Layers.css";
import * as directions from "../../src/tools/Directions/Directions.css";
import { button } from "../../src/ui/Button/Button.css";
import { row as listRow } from "../../src/ui/ListRow/ListRow.css";
import { basemapAreas } from "./basemapAreas";
import { contrastRows } from "./colour";
import * as foundations from "./Foundations.stories";
import { ICON_NAMES, iconName } from "./icons";
import { identityPage } from "./identity";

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
  it("shows an opaque pair at the ratio the theme package's contrast maths gives", () => {
    const { colour } = tokenValues.themeValues.light;
    const row = contrastRows().find(
      (pair) =>
        pair.foreground === "text" && pair.background === "pageBackground",
    );
    expect(row?.ratios.light).toBeCloseTo(
      contrastRatio(colour.text, colour.pageBackground),
      10,
    );
  });

  it("shows a translucent surface at its lowest ratio over every backdrop the theme measures", () => {
    const findings = checkThemeContrast({}).findings.filter(
      (finding) =>
        finding.theme === "dark" &&
        finding.foreground === "text" &&
        finding.background === "surface",
    );
    const row = contrastRows().find(
      (pair) => pair.foreground === "text" && pair.background === "surface",
    );
    expect(findings.length).toBeGreaterThan(1);
    expect(row?.ratios.dark).toBe(Math.min(...findings.map((f) => f.ratio)));
  });

  it("lists a row for every pair the theme checks, each meeting the ratio it names in both themes", () => {
    const rows = contrastRows();
    const pairs = new Set(
      checkThemeContrast({}).findings.map(
        (finding) => `${finding.foreground}/${finding.background}`,
      ),
    );
    expect(rows).toHaveLength(pairs.size);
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

describe("the identity page", () => {
  it("is titled Identity and keeps to the tiles and samples, with no table of roles", () => {
    const page = identityPage();
    expect(page.querySelector("h1")?.textContent).toBe("Identity");
    expect(page.querySelector("table")).toBeNull();
    const headings = [...page.querySelectorAll("h2")].map(
      (heading) => heading.textContent,
    );
    expect(headings).toEqual(["Light theme", "Dark theme"]);
  });

  it("draws every basemap area as a named tile in each theme, with the area's colour behind it", () => {
    const page = identityPage();
    const areaCount = Object.values(basemapAreas).flatMap(Object.values).length;
    for (const theme of ["light", "dark"]) {
      const band = page.querySelector(`[data-theme="${theme}"]`);
      const tiles = band?.querySelectorAll("ul:not([data-scene]) figure") ?? [];
      expect(tiles).toHaveLength(areaCount);
      for (const tile of tiles) {
        expect(tile.querySelector("figcaption")?.textContent).toMatch(
          /\(#[0-9a-f]{6}\)$/,
        );
        expect(tile.querySelector("svg")?.getAttribute("aria-hidden")).toBe(
          "true",
        );
      }
    }
  });

  it("draws each tile with the tools' own classes: the drawn shape, the crosshair, the selection and the stops", () => {
    const tile = identityPage().querySelector(
      '[data-theme="light"] ul:not([data-scene]) svg',
    );
    const classes = new Set(
      [...(tile?.querySelectorAll("[class]") ?? [])].map((element) =>
        element.getAttribute("class"),
      ),
    );
    for (const name of [
      overlays.drawFill,
      overlays.drawLine,
      overlays.drawVertex,
      overlays.drawVertexSelected,
      overlays.crosshairLine,
      layers.highlightArea,
      layers.highlightBadge,
      directions.stopDisc,
      directions.stopLetter,
    ]) {
      expect(classes).toContain(name);
    }
  });

  it("draws no distance label, because the map draws none", () => {
    expect(identityPage().textContent).not.toMatch(/\d\s?km/);
  });

  it("draws a selected area across a route, a selected route and the open card's outline in each theme", () => {
    const page = identityPage();
    for (const theme of ["light", "dark"]) {
      const captions = [
        ...page.querySelectorAll(
          `[data-theme="${theme}"] [data-scene="selection"] figcaption`,
        ),
      ].map((caption) => caption.textContent);
      expect(captions.length).toBeGreaterThan(0);
      for (const caption of captions) {
        expect(caption).toMatch(/selected area across a route/);
        expect(caption).toMatch(/selected route/);
        expect(caption).toMatch(/open card/);
        expect(caption).not.toMatch(/hover/);
      }
    }
  });

  it("shows the chrome's accent roles with the components' own classes, the selected row with its check", () => {
    const page = identityPage();
    for (const theme of ["light", "dark"]) {
      const band = page.querySelector(`[data-theme="${theme}"]`);
      expect(
        band?.querySelector(
          `.${button({ variant: "primary" }).split(" ").join(".")}`,
        ),
      ).not.toBeNull();
      const row = band?.querySelector('[data-sample-row="selected"]');
      expect(row?.getAttribute("class")).toBe(listRow({ selected: true }));
      expect(row?.querySelector("svg")).not.toBeNull();
    }
  });

  it("points to the issue that holds the colour-vision check", () => {
    const link = identityPage().querySelector(
      'a[href="https://github.com/MapCairn/mapcairn/issues/1552"]',
    );
    expect(link?.textContent?.length).toBeGreaterThan(0);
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
