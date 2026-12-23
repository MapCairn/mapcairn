// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  compositeOver,
  contrastRatio,
  parseColor,
  type Rgba,
  type ThemeName,
  toHex,
  tokenValues,
} from "@mapcairn/theme";

type ColorRoles = tokenValues.ColorRoles;
type ColorRole = keyof ColorRoles;

const { themeValues, representativeBackdrops, colorRoleNames } = tokenValues;

/** WCAG 2.2 AA minimums: 1.4.3 for text, 1.4.11 for icons, edges and focus. */
const AA_MINIMUM = { text: 4.5, "non-text": 3 } as const;

/** What a contrast pair carries, which sets its AA minimum. */
export type PairKind = keyof typeof AA_MINIMUM;

/** One foreground and background pairing the app relies on. */
export interface ContrastPair {
  /** Stable id, used for test ids and to link a color role to its pair. */
  readonly id: string;
  /** How the pair reads on the page, for example "Muted text on surface". */
  readonly label: string;
  readonly foreground: ColorRole;
  /**
   * The role underneath, or `basemaps` for a map overlay drawn straight on
   * the map, which is measured over every representative basemap.
   */
  readonly background: ColorRole | "basemaps";
  readonly kind: PairKind;
  /** The AA minimum ratio for {@link kind}. */
  readonly minimum: number;
  /**
   * True for a map overlay that is drawn on a halo (`mapHalo`), so it may show
   * by its halo. A mark drawn without one is measured against the map alone.
   */
  readonly drawnWithHalo?: boolean;
  /** The halo such a mark is drawn on, when it is not `mapHalo`: the route is drawn on `mapRouteCasing`. */
  readonly halo?: ColorRole;
}

/** Builds a pair with the minimum that matches its kind. */
function pair(
  id: string,
  label: string,
  foreground: ColorRole,
  background: ColorRole | "basemaps",
  kind: PairKind,
): ContrastPair {
  return { id, label, foreground, background, kind, minimum: AA_MINIMUM[kind] };
}

/**
 * The pairs `packages/theme/src/contrast.test.ts` and `mapRoles.test.ts`
 * enforce for the default color set, so the guide shows exactly what the tokens promise. Hairlines,
 * the scrim, the chrome border and the translucent map fills are exempt
 * there and are left out here. A map overlay is shown over the representative
 * backdrops only; `mapRoles.test.ts` also holds the map identity roles to 3:1
 * over every area color of every basemap.
 */
export const CONTRAST_PAIRS: readonly ContrastPair[] = [
  pair("text-surface", "Text on surface", "text", "surface", "text"),
  pair("text-page", "Text on a full page", "text", "pageBackground", "text"),
  pair(
    "muted-surface",
    "Muted text on surface",
    "textMuted",
    "surface",
    "text",
  ),
  pair("accent-surface", "Accent text on surface", "accent", "surface", "text"),
  pair("danger-surface", "Danger text on surface", "danger", "surface", "text"),
  pair(
    "text-raised",
    "Text on raised surface",
    "text",
    "surfaceRaised",
    "text",
  ),
  pair(
    "muted-raised",
    "Muted text on raised surface",
    "textMuted",
    "surfaceRaised",
    "text",
  ),
  pair(
    "on-accent",
    "Text on an accent fill",
    "accentContrast",
    "accent",
    "text",
  ),
  pair(
    "on-accent-fill",
    "Text on a filled control",
    "accentContrast",
    "accentFill",
    "text",
  ),
  pair("text-accent-tint", "Text on accent tint", "text", "accentTint", "text"),
  pair(
    "text-selected-row",
    "Text on a selected row",
    "text",
    "selectedRow",
    "text",
  ),
  pair(
    "accent-accent-tint",
    "Accent text on accent tint",
    "accent",
    "accentTint",
    "text",
  ),
  pair("text-danger-tint", "Text on danger tint", "text", "dangerTint", "text"),
  pair(
    "danger-danger-tint",
    "Danger text on danger tint",
    "danger",
    "dangerTint",
    "text",
  ),
  pair(
    "boundary-surface",
    "Control edge on surface",
    "controlBoundary",
    "surface",
    "non-text",
  ),
  pair(
    "ring-surface",
    "Focus ring on surface",
    "focusRing",
    "surface",
    "non-text",
  ),
  pair(
    "ring-inner",
    "Focus ring against its inner tone",
    "focusRingInner",
    "focusRing",
    "non-text",
  ),
  {
    ...pair(
      "pin-basemap",
      "Pin on any basemap",
      "mapPin",
      "basemaps",
      "non-text",
    ),
    drawnWithHalo: true,
  },
  {
    ...pair(
      "accuracy-basemap",
      "Accuracy outline on any basemap",
      "mapAccuracy",
      "basemaps",
      "non-text",
    ),
    drawnWithHalo: true,
  },
  {
    ...pair(
      "draw-basemap",
      "Drawn line on any basemap",
      "mapDrawLine",
      "basemaps",
      "non-text",
    ),
    drawnWithHalo: true,
  },
  {
    ...pair(
      "selection-basemap",
      "Selection on any basemap",
      "mapSelection",
      "basemaps",
      "non-text",
    ),
    drawnWithHalo: true,
  },
  {
    ...pair(
      "route-basemap",
      "Route on any basemap",
      "mapRoute",
      "basemaps",
      "non-text",
    ),
    drawnWithHalo: true,
    halo: "mapRouteCasing",
  },
  pair(
    "route-casing",
    "Route against its casing",
    "mapRoute",
    "mapRouteCasing",
    "non-text",
  ),
  pair("pin-halo", "Pin against its halo", "mapPin", "mapHalo", "non-text"),
  pair(
    "line-halo",
    "Crosshair (measure ink) against its halo",
    "mapMeasureLine",
    "mapHalo",
    "non-text",
  ),
];

/** Why a color role has no contrast pair of its own. */
export interface ExemptRole {
  readonly exempt: string;
}

/**
 * The pair each color role is judged by, or the reason it has none. A
 * `Record` over every role, so a new role fails typecheck until it is placed.
 */
export const ROLE_PAIRS: Readonly<Record<ColorRole, string | ExemptRole>> = {
  surface: "text-surface",
  surfaceRaised: "text-raised",
  text: "text-surface",
  textMuted: "muted-surface",
  accent: "accent-surface",
  accentTint: "text-accent-tint",
  accentContrast: "on-accent",
  accentFill: "on-accent-fill",
  selectedRow: "text-selected-row",
  hairline: { exempt: "Decorative divider (WCAG 1.4.11 exempt)" },
  controlBoundary: "boundary-surface",
  chromeBorder: {
    exempt:
      "Transparent in light until forced colors paint it; a pale ring in dark, checked against the Dark basemap in contrast.test.ts",
  },
  danger: "danger-surface",
  dangerTint: "danger-danger-tint",
  scrim: { exempt: "Veil behind a modal, carries no content" },
  focusRing: "ring-surface",
  focusRingInner: "ring-inner",
  pageBackground: "text-page",
  mapBackground: { exempt: "Backdrop before tiles load, carries no content" },
  mapGlobeSpace: { exempt: "Space around the globe, carries no content" },
  mapPin: "pin-basemap",
  mapMeasureLine: "line-halo",
  mapMeasureFill: { exempt: "Translucent fill, its outline carries 3:1" },
  mapAccuracy: "accuracy-basemap",
  mapAccuracyFill: { exempt: "Translucent fill, its outline carries 3:1" },
  mapHalo: "pin-halo",
  mapDrawLine: "draw-basemap",
  mapDrawFill: { exempt: "Translucent fill, its outline carries 3:1" },
  mapSelection: "selection-basemap",
  mapSelectionFill: { exempt: "Translucent fill, its outline carries 3:1" },
  mapRoute: "route-basemap",
  mapRouteCasing: "route-casing",
};

/**
 * The opaque colors a pair's background becomes. A translucent surface takes
 * on whatever map is under it, so it is flattened over pure white, pure black
 * and Fiord's mid-dark land, the extremes and the mid-tone; a map overlay is
 * placed on every representative basemap.
 */
function backgroundsFor(pairing: ContrastPair, roles: ColorRoles): Rgba[] {
  if (pairing.background === "basemaps") {
    return Object.values(representativeBackdrops).map((backdrop) =>
      parseColor(backdrop),
    );
  }
  const role = roles[pairing.background];
  return [
    representativeBackdrops.white,
    representativeBackdrops.black,
    representativeBackdrops.defaultDarkBasemap,
  ].map((backdrop) => compositeOver(role, backdrop));
}

/**
 * The contrast of a pair over one backdrop. A map overlay drawn on a halo shows
 * when the mark clears the backdrop, or when its halo clears the backdrop and
 * the mark clears its halo; any other pair, and a mark with no halo, is the
 * plain ratio.
 */
function ratioOver(
  pairing: ContrastPair,
  roles: ColorRoles,
  under: Rgba,
): number {
  const mark = compositeOver(roles[pairing.foreground], under);
  const direct = contrastRatio(mark, under);
  if (pairing.background !== "basemaps" || pairing.drawnWithHalo !== true) {
    return direct;
  }
  const halo = parseColor(roles[pairing.halo ?? "mapHalo"]);
  const byHalo = Math.min(
    contrastRatio(halo, under),
    contrastRatio(mark, halo),
  );
  return Math.max(direct, byHalo);
}

/** The worst-case contrast ratio of a pair in one set of color roles. */
export function measurePair(pairing: ContrastPair, roles: ColorRoles): number {
  return Math.min(
    ...backgroundsFor(pairing, roles).map((under) =>
      ratioOver(pairing, roles, under),
    ),
  );
}

/**
 * A ratio as `4.56:1`, rounded down so a ratio just under the minimum never
 * displays as if it met it.
 */
export function formatRatio(ratio: number): string {
  return `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1`;
}

/** One theme's result for a pair. */
export interface PairResult {
  readonly ratio: number;
  readonly passes: boolean;
}

/** A pair with its result in both themes. */
export interface ContrastRow extends ContrastPair {
  readonly light: PairResult;
  readonly dark: PairResult;
}

/** Measures a pair in one theme's default colors. */
function resultIn(pairing: ContrastPair, theme: ThemeName): PairResult {
  const ratio = measurePair(pairing, themeValues[theme].color);
  return { ratio, passes: ratio >= pairing.minimum };
}

/** Every pair in {@link CONTRAST_PAIRS}, measured in light and dark. */
export function contrastRows(): ContrastRow[] {
  return CONTRAST_PAIRS.map((pairing) => ({
    ...pairing,
    light: resultIn(pairing, "light"),
    dark: resultIn(pairing, "dark"),
  }));
}

/** A color role as the swatch grid shows it. */
export interface ColorRoleRow {
  readonly role: ColorRole;
  readonly lightHex: string;
  readonly darkHex: string;
  /** The pair the role is judged by, measured, or undefined when it is exempt. */
  readonly pair?: ContrastRow;
  /** Why the role has no pair, when it has none. */
  readonly exempt?: string;
}

/** Every color role, in token order, with hex values and its contrast pair. */
export function colorRoleRows(): ColorRoleRow[] {
  const rows = contrastRows();
  return colorRoleNames.map((role) => {
    const entry = ROLE_PAIRS[role];
    const base = {
      role,
      lightHex: toHex(parseColor(themeValues.light.color[role])),
      darkHex: toHex(parseColor(themeValues.dark.color[role])),
    };
    if (typeof entry === "string") {
      return { ...base, pair: rows.find((row) => row.id === entry) };
    }
    return { ...base, exempt: entry.exempt };
  });
}
