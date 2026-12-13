// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type ContrastFinding,
  checkThemeContrast,
  type ThemeName,
  tokens,
  tokenValues,
} from "@mapcairn/theme";
import * as styles from "./Foundations.css";
import { dataTable, make, page, sample, section } from "./page";

/** A colour role's name, as `tokenValues` and `tokens.colour` spell it. */
type Role = keyof tokenValues.ColourRoles;

/** The themes in the order the page lists them. */
const THEMES: readonly ThemeName[] = ["light", "dark"];

/** One pair the theme package checks, with its worst measured ratio in each theme. */
export interface ContrastRow {
  readonly foreground: ContrastFinding["foreground"];
  readonly background: ContrastFinding["background"];
  readonly kind: ContrastFinding["kind"];
  readonly required: number;
  /** The lowest ratio over every backdrop the theme package measures the pair over. */
  readonly ratios: Record<ThemeName, number>;
}

/** The identity of a pair across themes and backdrops. */
function pairKey({ foreground, background }: ContrastFinding): string {
  return `${foreground}\u0000${background}`;
}

/**
 * Every pair of the theme package's own contrast check, read from
 * `checkThemeContrast` with no override, so the page cannot list a pair the
 * theme does not keep or show a friendlier ratio than the one it enforces. A
 * translucent surface is measured over every backdrop and its lowest ratio
 * shown.
 */
export function contrastRows(): readonly ContrastRow[] {
  const rows = new Map<string, ContrastRow>();
  for (const finding of checkThemeContrast({}).findings) {
    const key = pairKey(finding);
    const row = rows.get(key) ?? {
      foreground: finding.foreground,
      background: finding.background,
      kind: finding.kind,
      required: finding.required,
      ratios: {
        light: Number.POSITIVE_INFINITY,
        dark: Number.POSITIVE_INFINITY,
      },
    };
    row.ratios[finding.theme] = Math.min(
      row.ratios[finding.theme],
      finding.ratio,
    );
    rows.set(key, row);
  }
  return [...rows.values()];
}

/** A ratio as it is written: two decimals and `:1`. */
function formatRatio(value: number): string {
  return `${value.toFixed(2)}:1`;
}

/** The token that draws a background: the bare map is drawn as the map's own background. */
function backgroundRole(background: ContrastRow["background"]): Role {
  return background === "map" ? "mapBackground" : background;
}

/** A role's colour as a swatch beside its value. */
function swatchCell(theme: ThemeName, role: Role): HTMLElement {
  const swatch = sample(styles.swatch);
  swatch.style.backgroundColor = tokens.colour[role];
  return make(
    "span",
    undefined,
    swatch,
    ` ${tokenValues.themeValues[theme].colour[role]}`,
  );
}

/** A sample of one colour on another: "Aa" for text, a bar for a mark. */
function pairCell({ foreground, background, kind }: ContrastRow): HTMLElement {
  const box = sample(styles.pairSample);
  box.style.backgroundColor = tokens.colour[backgroundRole(background)];
  box.style.color = tokens.colour[foreground];
  if (kind === "text") {
    box.append("Aa");
    return box;
  }
  const bar = make("span", styles.pairBar);
  bar.style.backgroundColor = tokens.colour[foreground];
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
        "Lowest ratio",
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
    "Use these roles, never a raw value: each has a light and a dark value, and the pairs below are the ones the theme package checks, shown at their lowest ratio over the backdrops it measures.",
    ...THEMES.map(themeSection),
  );
}
