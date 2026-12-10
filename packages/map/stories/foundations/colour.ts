// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  compositeOver,
  contrastRatio,
  parseColour,
  type ThemeName,
  tokens,
  tokenValues,
} from "@mapcairn/theme";
import * as styles from "./Foundations.css";
import { dataTable, make, page, section } from "./page";

/** A colour role's name, as `tokenValues` and `tokens.color` spell it. */
type Role = keyof tokenValues.ColourRoles;

/** WCAG 2.2 AA contrast for text. */
const TEXT_RATIO = 4.5;
/** WCAG 2.2 AA contrast for icons, control edges and the focus ring. */
const NON_TEXT_RATIO = 3;

/** Whether a pair is read as text or as a mark. */
type PairKind = "text" | "non-text";

/** One colour drawn on another, as the interface draws it. */
interface ContrastPair {
  readonly foreground: Role;
  readonly background: Role;
  readonly kind: PairKind;
}

/**
 * The pairs the interface draws, each held to WCAG 2.2 AA in both themes: the
 * same pairs the theme package's contrast check keeps, named here by role.
 */
export const CONTRAST_PAIRS: readonly ContrastPair[] = [
  { foreground: "text", background: "surface", kind: "text" },
  { foreground: "textMuted", background: "surface", kind: "text" },
  { foreground: "accent", background: "surface", kind: "text" },
  { foreground: "danger", background: "surface", kind: "text" },
  { foreground: "controlBoundary", background: "surface", kind: "non-text" },
  { foreground: "focusRing", background: "surface", kind: "non-text" },
  { foreground: "accentContrast", background: "accent", kind: "text" },
  { foreground: "text", background: "accentTint", kind: "text" },
  { foreground: "textMuted", background: "accentTint", kind: "text" },
  { foreground: "accent", background: "accentTint", kind: "text" },
  { foreground: "controlBoundary", background: "accentTint", kind: "non-text" },
  { foreground: "text", background: "dangerTint", kind: "text" },
  { foreground: "danger", background: "dangerTint", kind: "text" },
  { foreground: "focusRingInner", background: "focusRing", kind: "non-text" },
  { foreground: "text", background: "pageBackground", kind: "text" },
  { foreground: "textMuted", background: "pageBackground", kind: "text" },
  { foreground: "accent", background: "pageBackground", kind: "text" },
  { foreground: "text", background: "mapHalo", kind: "text" },
];

/** The themes in the order the page lists them. */
const THEMES: readonly ThemeName[] = ["light", "dark"];

/**
 * The contrast ratio of a role over another in a theme. A translucent colour
 * is flattened first: the background over the theme's default basemap, then the
 * foreground over the background.
 */
export function ratio(
  theme: ThemeName,
  foreground: Role,
  background: Role,
): number {
  const colours = tokenValues.themeValues[theme].colour;
  const under = compositeOver(
    colours[background],
    parseColour(colours.mapBackground),
  );
  return contrastRatio(compositeOver(colours[foreground], under), under);
}

/** A pair with the ratio it measures in each theme and the ratio it needs. */
export interface ContrastRow extends ContrastPair {
  readonly required: number;
  readonly ratios: Record<ThemeName, number>;
}

/** Every pair, measured in both themes. */
export function contrastRows(): readonly ContrastRow[] {
  return CONTRAST_PAIRS.map((pair) => ({
    ...pair,
    required: pair.kind === "text" ? TEXT_RATIO : NON_TEXT_RATIO,
    ratios: {
      light: ratio("light", pair.foreground, pair.background),
      dark: ratio("dark", pair.foreground, pair.background),
    },
  }));
}

/** A ratio as it is written: two decimals and `:1`. */
function formatRatio(value: number): string {
  return `${value.toFixed(2)}:1`;
}

/** A role's colour as a swatch beside its value. */
function swatchCell(theme: ThemeName, role: Role): HTMLElement {
  const swatch = make("span", styles.swatch);
  swatch.style.backgroundColor = tokens.color[role];
  swatch.setAttribute("aria-hidden", "true");
  swatch.dataset.sample = "";
  return make(
    "span",
    undefined,
    swatch,
    ` ${tokenValues.themeValues[theme].colour[role]}`,
  );
}

/** A sample of one colour on another: "Aa" for text, a bar for a mark. */
function pairCell({ foreground, background, kind }: ContrastPair): HTMLElement {
  const box = make("span", styles.pairSample);
  box.style.backgroundColor = tokens.color[background];
  box.style.color = tokens.color[foreground];
  box.setAttribute("aria-hidden", "true");
  box.dataset.sample = "";
  if (kind === "text") {
    box.append("Aa");
    return box;
  }
  const bar = make("span", styles.pairBar);
  bar.style.backgroundColor = tokens.color[foreground];
  box.append(bar);
  return box;
}

/** Both of a theme's tables, inside a band that carries the theme. */
function themeSection(theme: ThemeName): HTMLElement {
  const band = make(
    "div",
    styles.band,
    dataTable({
      caption: `Colour roles, ${theme} theme`,
      headers: ["Role", "Value"],
      rows: tokenValues.colourRoleNames.map((role) => [
        role,
        swatchCell(theme, role),
      ]),
    }),
    dataTable({
      caption: `Contrast pairs, ${theme} theme`,
      headers: [
        "Foreground",
        "Background",
        "Sample",
        "Ratio",
        "Needs",
        "Result",
      ],
      rows: contrastRows().map((row) => {
        const measured = row.ratios[theme];
        return [
          row.foreground,
          row.background,
          pairCell(row),
          formatRatio(measured),
          `${formatRatio(row.required)} ${row.kind}`,
          make(
            "span",
            styles.result,
            measured >= row.required ? "Passes AA" : "Fails AA",
          ),
        ];
      }),
    }),
  );
  band.dataset.theme = theme;
  return section(theme === "light" ? "Light theme" : "Dark theme", band);
}

/** The colour page: every role and every pair's measured contrast, in both themes. */
export function colourPage(): HTMLElement {
  return page(
    "Colour",
    "Use these roles, never a raw value: each has a light and a dark value, and the pairs below show the contrast the interface relies on. Translucent surfaces are measured over the theme's default basemap.",
    ...THEMES.map(themeSection),
  );
}
