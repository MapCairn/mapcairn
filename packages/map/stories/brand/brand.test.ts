// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { contrastRatio, tokenValues } from "@mapcairn/theme";
import { describe, expect, it } from "vitest";
import { DIRECTION_ART, LOGO_ART, MASCOT_ART, PREVIOUS_MARK } from "./assets";
import {
  DECIDED_HEADINGS,
  decidedPage,
  inlineSvg,
  LOCKUP_WIDTHS,
  logoPage,
  MARK_SIZES,
  mascotPage,
  PLAIN_SURFACES,
  REFERENCE_HEADING,
  SMALL_CUT_LIMIT,
  SURFACES,
  surfaceColours,
} from "./brand";
import {
  DECISION,
  DECISION_ISSUE,
  DIRECTION_NOTES,
  MASCOT_NOTES,
} from "./concepts";

/** The folder that holds the exploration artwork. */
const ART_FOLDER = resolve(
  import.meta.dirname,
  "../../../../docs/brand/exploration",
);

/** The artwork files, by name. */
const ART_FILES = readdirSync(ART_FOLDER).filter((name) =>
  name.endsWith(".svg"),
);

/** The namespace declaration every SVG carries, which is not a request. */
const XMLNS = 'xmlns="http://www.w3.org/2000/svg"';

describe("the exploration artwork", () => {
  it("is in the folder, as SVG only", () => {
    expect(ART_FILES.length).toBeGreaterThanOrEqual(14);
    expect(readdirSync(ART_FOLDER).sort()).toEqual([...ART_FILES].sort());
  });

  it.each(ART_FILES)(
    "%s has a title and no raster, text, script or remote reference",
    (name) => {
      const text = readFileSync(resolve(ART_FOLDER, name), "utf8");
      const parsed = new DOMParser().parseFromString(text, "image/svg+xml");
      expect(parsed.querySelector("parsererror")).toBeNull();
      expect(
        parsed.querySelector("svg > title")?.textContent?.length,
      ).toBeGreaterThan(0);
      const withoutNamespace = text.replace(XMLNS, "");
      expect(withoutNamespace).not.toMatch(/https?:|\/\//);
      expect(withoutNamespace).not.toMatch(/url\(/i);
      expect(
        parsed.querySelector("image, text, script, foreignObject, use"),
      ).toBeNull();
      expect(text).not.toMatch(/\bhref\s*=/);
    },
  );

  it.each(ART_FILES)(
    "%s has no double hyphen inside a comment, which a strict XML parser refuses",
    (name) => {
      const text = readFileSync(resolve(ART_FOLDER, name), "utf8");
      for (const [, body = ""] of text.matchAll(/<!--([\s\S]*?)-->/g)) {
        expect(body).not.toContain("--");
      }
    },
  );

  it("is all drawn in the brand colours and the theme's custom properties", () => {
    for (const name of ART_FILES) {
      const text = readFileSync(resolve(ART_FOLDER, name), "utf8");
      const hexes = text.match(/#[0-9a-f]{3,8}\b/gi) ?? [];
      for (const hex of hexes) {
        expect(["#0d70d4", "#fff", "#2e3438"], `${name} uses ${hex}`).toContain(
          hex.toLowerCase(),
        );
      }
    }
  });

  it("is each used by the page, so no file is left unshown", () => {
    const assets = readFileSync(
      resolve(import.meta.dirname, "assets.ts"),
      "utf8",
    );
    for (const name of ART_FILES) {
      expect(assets, name).toContain(name);
    }
  });
});

describe("a piece of artwork on the page", () => {
  it("is sized, painted by the surface's classes and hidden from assistive technology", () => {
    const svg = inlineSvg(DIRECTION_ART.a.mark, 64);
    expect(svg.getAttribute("width")).toBe("64");
    expect(svg.getAttribute("height")).toBe("64");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.querySelector("style, title")).toBeNull();
    expect(svg.querySelector(".stone")).not.toBeNull();
  });

  it("sizes a file with no view box as a square and refuses a file that is not an SVG", () => {
    const bare = '<svg xmlns="http://www.w3.org/2000/svg"/>';
    expect(inlineSvg(bare, 10).getAttribute("height")).toBe("10");
    expect(() =>
      inlineSvg('<p xmlns="http://www.w3.org/1999/xhtml"/>', 10),
    ).toThrow("not an SVG");
  });

  it("keeps a lockup's proportions", () => {
    const svg = inlineSvg(DIRECTION_ART.a.lockup, 360);
    expect(svg.getAttribute("height")).toBe("100");
  });

  it("takes the logo's blue from the accent ramp and a halo from the page", () => {
    const [light, dark] = PLAIN_SURFACES.map(surfaceColours);
    expect(light?.["--brand-stone"]).toBe(tokenValues.accent[600]);
    expect(dark?.["--brand-stone"]).toBe(tokenValues.accent[300]);
    expect(light?.["--brand-halo"]).toBe(
      tokenValues.themeValues.light.colour.pageBackground,
    );
  });

  it("is drawn in the text colour alone on a one-colour surface", () => {
    for (const spec of SURFACES.filter((surface) => surface.mono)) {
      const colours = surfaceColours(spec);
      expect(colours["--brand-stone"]).toBe(colours["--brand-ink"]);
    }
  });
});

/** The sections of the logo page that hold a direction, after the reference. */
function directionSections(page: HTMLElement): HTMLElement[] {
  return [...page.querySelectorAll<HTMLElement>("section")].slice(1);
}

/** The page for a story, as a list of its images. */
function images(page: HTMLElement): HTMLElement[] {
  return [...page.querySelectorAll<HTMLElement>('[role="img"]')];
}

describe("the logo directions page", () => {
  const page = logoPage();

  it("is a main landmark with one h1, an introduction and a section for each direction", () => {
    expect(page.tagName).toBe("MAIN");
    expect(page.querySelectorAll("h1")).toHaveLength(1);
    expect(page.querySelector("h1 + p")?.textContent?.length).toBeGreaterThan(
      0,
    );
    expect([...page.querySelectorAll("h2")].map((h) => h.textContent)).toEqual([
      REFERENCE_HEADING,
      ...Object.values(DIRECTION_NOTES).map((note) => note.name),
    ]);
  });

  it("records the decision and where it was made", () => {
    expect(page.querySelector("h1 + p")?.textContent).toContain(DECISION);
    expect(DECISION).toContain(DECISION_ISSUE);
    expect(mascotPage().querySelector("h1 + p")?.textContent).toContain(
      DECISION,
    );
  });

  it("shows the previous mark first, kept as history, on every surface", () => {
    const [reference] = page.querySelectorAll("section");
    const surfaces = reference?.querySelectorAll('[role="img"]') ?? [];
    expect(surfaces).toHaveLength(SURFACES.length);
    expect(surfaces[0]?.getAttribute("aria-label")).toContain("Previous mark");
    expect(
      inlineSvg(PREVIOUS_MARK, 64).querySelectorAll(".stone"),
    ).toHaveLength(4);
  });

  it("names the small cut in the caption and the sizes in the image's name", () => {
    const [, first] = page.querySelectorAll("section");
    const cell = first?.querySelector("figure");
    expect(cell?.querySelector("figcaption")?.textContent).toBe(
      "On light, 16 and 32 px (small cut), 64 and 256 px",
    );
    expect(
      cell?.querySelector('[role="img"]')?.getAttribute("aria-label"),
    ).toBe(
      `${DIRECTION_NOTES.a.name} mark, on light, 16 and 32 px (small cut), 64 and 256 px`,
    );
  });

  it("shows each direction's mark at 16, 32, 64 and 256 pixels on every surface, with the small cut at the small sizes", () => {
    for (const section of directionSections(page)) {
      const marks = [...section.querySelectorAll("ul")][0];
      const surfaces = marks?.querySelectorAll('[role="img"]') ?? [];
      expect(surfaces).toHaveLength(SURFACES.length);
      for (const surface of surfaces) {
        const widths = [...surface.querySelectorAll("svg")].map((svg) =>
          Number(svg.getAttribute("width")),
        );
        expect(widths).toEqual([...MARK_SIZES]);
      }
    }
    const small = inlineSvg(DIRECTION_ART.a.small, SMALL_CUT_LIMIT);
    expect(small.querySelectorAll("polygon.stone")).toHaveLength(3);
  });

  it("shows each lockup on the plain surfaces and in one colour", () => {
    for (const section of directionSections(page)) {
      const lockups = [...section.querySelectorAll("ul")][1];
      const surfaces = lockups?.querySelectorAll('[role="img"]') ?? [];
      expect(surfaces).toHaveLength(SURFACES.filter((s) => !s.busy).length);
      expect(surfaces[0]?.querySelectorAll("svg")).toHaveLength(
        LOCKUP_WIDTHS.length,
      );
    }
  });

  it("names every image, and keeps the artwork inside it out of the accessibility tree", () => {
    for (const image of images(page)) {
      expect(image.getAttribute("aria-label")?.length).toBeGreaterThan(0);
      for (const svg of image.querySelectorAll("svg")) {
        expect(svg.getAttribute("aria-hidden")).toBe("true");
      }
    }
  });

  it("gives each direction a rationale of two or three sentences and a neutral assessment", () => {
    for (const note of Object.values(DIRECTION_NOTES)) {
      expect(note.rationale.split(/(?<=\.)\s/).length).toBeGreaterThanOrEqual(
        2,
      );
      expect(note.rationale.split(/(?<=\.)\s/).length).toBeLessThanOrEqual(3);
      expect(note.assessment).toMatch(/^Assessment: /);
      expect(note.name).toMatch(/\(exploration\)$/);
    }
  });
});

describe("the mascot concepts page", () => {
  const page = mascotPage();

  it("is a main landmark with one h1, an introduction and a section for each concept", () => {
    expect(page.tagName).toBe("MAIN");
    expect(page.querySelectorAll("h1")).toHaveLength(1);
    expect(page.querySelector("h1 + p")?.textContent?.length).toBeGreaterThan(
      0,
    );
    expect([...page.querySelectorAll("h2")].map((h) => h.textContent)).toEqual(
      Object.values(MASCOT_NOTES).map((note) => note.name),
    );
  });

  it("shows the stoneling in three poses and every concept at 64 and 256 pixels in both themes", () => {
    const [stoneling] = page.querySelectorAll("section");
    expect(
      [...(stoneling?.querySelectorAll("h3") ?? [])].map((h) => h.textContent),
    ).toEqual(["Neutral", "Pointing the way", "Lost or offline"]);
    for (const image of images(page)) {
      const widths = [...image.querySelectorAll("svg")].map((svg) =>
        svg.getAttribute("width"),
      );
      expect(widths).toEqual(["64", "256"]);
    }
    expect(images(page)).toHaveLength(5 * PLAIN_SURFACES.length);
  });

  it("has artwork for each pose and each other concept", () => {
    const art = [
      ...Object.values(MASCOT_ART.stoneling),
      MASCOT_ART.waymarker,
      MASCOT_ART.family,
    ];
    expect(new Set(art).size).toBe(art.length);
  });

  it("gives each concept a rationale of two or three sentences and a neutral assessment", () => {
    for (const note of Object.values(MASCOT_NOTES)) {
      expect(note.rationale.split(/(?<=\.)\s/).length).toBeGreaterThanOrEqual(
        2,
      );
      expect(note.rationale.split(/(?<=\.)\s/).length).toBeLessThanOrEqual(3);
      expect(note.assessment).toMatch(/^Assessment: /);
      expect(note.name).toMatch(/\(exploration\)$/);
    }
  });
});

/** The folder that holds the production brand files. */
const BRAND_FOLDER = resolve(import.meta.dirname, "../../../../docs/brand");

/** The production files, by name. */
const BRAND_FILES = readdirSync(BRAND_FOLDER).filter((name) =>
  name.endsWith(".svg"),
);

/** The repository's root, for the files that embed the mark. */
const ROOT = resolve(import.meta.dirname, "../../../..");

/** The colours the production files may use: the logo's blues, the halos, the ink and white. */
const BRAND_COLOURS = {
  markOnLight: "#0d70d4",
  markOnDark: "#94c1fa",
  markOnDarkTile: "#062d59",
  lightInk: "#2e3438",
  darkInk: "#c9cdcf",
  white: "#fff",
  darkHalo: "#1b1d22",
  githubDark: "#0d1117",
} as const;

/** The stones' outlines in an SVG text, in order. */
function polygonsIn(text: string): string[] {
  const svg = new DOMParser().parseFromString(text, "image/svg+xml");
  return [...svg.querySelectorAll("polygon.stone, polygon[fill='#fff']")].map(
    (polygon) => polygon.getAttribute("points") ?? "",
  );
}

describe("the production brand files", () => {
  it("are the mark, its small cut, the lockups and the one-colour and reversed versions", () => {
    expect(BRAND_FILES.sort()).toEqual([
      "logo-lockup-dark.svg",
      "logo-lockup-light.svg",
      "logo-lockup-one-colour.svg",
      "logo-lockup-reversed.svg",
      "logo-lockup-stacked-dark.svg",
      "logo-lockup-stacked-light.svg",
      "logo-mark-dark.svg",
      "logo-mark-light.svg",
      "logo-mark-one-colour.svg",
      "logo-mark-reversed.svg",
      "logo-mark-small.svg",
      "logo-mark.svg",
    ]);
  });

  it.each(BRAND_FILES)(
    "%s parses, has a title and makes no request",
    (name) => {
      const text = readFileSync(resolve(BRAND_FOLDER, name), "utf8");
      const parsed = new DOMParser().parseFromString(text, "image/svg+xml");
      expect(parsed.querySelector("parsererror")).toBeNull();
      expect(parsed.querySelector("svg > title")?.textContent).toBe("MapCairn");
      expect(text.replace(XMLNS, "")).not.toMatch(/https?:|\/\/|url\(/i);
      expect(parsed.querySelector("image, text, script, use")).toBeNull();
    },
  );

  it("use only the brand's colours", () => {
    for (const name of BRAND_FILES) {
      const text = readFileSync(resolve(BRAND_FOLDER, name), "utf8");
      for (const hex of text.match(/#[0-9a-f]{3,8}\b/gi) ?? []) {
        expect(Object.values(BRAND_COLOURS), `${name}: ${hex}`).toContain(
          hex.toLowerCase(),
        );
      }
    }
  });

  it("keep the stones at 3:1 or more against every surface they are drawn for", () => {
    const pairs: readonly (readonly [string, string])[] = [
      [BRAND_COLOURS.markOnLight, BRAND_COLOURS.white],
      [BRAND_COLOURS.markOnDark, BRAND_COLOURS.darkHalo],
      [BRAND_COLOURS.markOnDark, BRAND_COLOURS.githubDark],
      [BRAND_COLOURS.white, BRAND_COLOURS.markOnLight],
      [BRAND_COLOURS.markOnDarkTile, BRAND_COLOURS.markOnDark],
      [BRAND_COLOURS.lightInk, BRAND_COLOURS.white],
      [BRAND_COLOURS.darkInk, BRAND_COLOURS.darkHalo],
    ];
    for (const [stone, surface] of pairs) {
      expect(
        contrastRatio(stone, surface),
        `${stone} on ${surface}`,
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it("put the small cut's stones in every favicon", () => {
    const small = polygonsIn(
      readFileSync(resolve(BRAND_FOLDER, "logo-mark-small.svg"), "utf8"),
    );
    expect(small).toHaveLength(3);
    for (const file of [
      "packages/web/scripts/icons/favicon.svg",
      "packages/web/scripts/icons/mark.svg",
      "packages/web/public/favicon.svg",
      "sites/docs/static/favicon.svg",
      "packages/map/.storybook/public/favicon.svg",
    ]) {
      expect(
        polygonsIn(readFileSync(resolve(ROOT, file), "utf8")),
        file,
      ).toEqual(small);
    }
  });

  it("put the four-stone mark in the app icons of 150 px and more", () => {
    const mark = polygonsIn(
      readFileSync(resolve(BRAND_FOLDER, "logo-mark.svg"), "utf8"),
    );
    expect(mark).toHaveLength(4);
    for (const file of [
      "mark-large.svg",
      "mark-bleed.svg",
      "mark-maskable.svg",
      "mstile-glyph.svg",
    ]) {
      expect(
        polygonsIn(
          readFileSync(
            resolve(ROOT, "packages/web/scripts/icons", file),
            "utf8",
          ),
        ),
        file,
      ).toEqual(mark);
    }
  });
});

describe("the decided logo page", () => {
  const page = decidedPage();

  it("is a main landmark with one h1, the decision in its introduction and a section for each form", () => {
    expect(page.tagName).toBe("MAIN");
    expect(page.querySelectorAll("h1")).toHaveLength(1);
    expect(page.querySelector("h1 + p")?.textContent).toContain(DECISION);
    expect([...page.querySelectorAll("h2")].map((h) => h.textContent)).toEqual([
      ...DECIDED_HEADINGS,
    ]);
  });

  it("shows the mark at 16, 32, 64 and 256 pixels on every surface, with the small cut at the small sizes", () => {
    const [marks] = page.querySelectorAll("section");
    const surfaces = marks?.querySelectorAll('[role="img"]') ?? [];
    expect(surfaces).toHaveLength(SURFACES.length);
    for (const surface of surfaces) {
      const svgs = [...surface.querySelectorAll("svg")];
      expect(svgs.map((svg) => Number(svg.getAttribute("width")))).toEqual([
        ...MARK_SIZES,
      ]);
      expect(
        svgs.map((svg) => svg.querySelectorAll("polygon.stone").length),
      ).toEqual(MARK_SIZES.map((size) => (size <= SMALL_CUT_LIMIT ? 3 : 4)));
    }
  });

  it("shows each lockup in the theme it is drawn for, and the one-colour and reversed forms", () => {
    const [, lockups, mono] = page.querySelectorAll("section");
    expect(lockups?.querySelectorAll('[role="img"]')).toHaveLength(
      PLAIN_SURFACES.length * 2,
    );
    expect(mono?.querySelectorAll('[role="img"]')).toHaveLength(2);
    expect(
      inlineSvg(LOGO_ART.lockupReversed, 280).querySelector("polygon"),
    ).toBeNull();
  });

  it("names every image, and keeps the artwork inside it out of the accessibility tree", () => {
    for (const image of images(page)) {
      expect(image.getAttribute("aria-label")?.length).toBeGreaterThan(0);
      for (const svg of image.querySelectorAll("svg")) {
        expect(svg.getAttribute("aria-hidden")).toBe("true");
      }
    }
  });
});
