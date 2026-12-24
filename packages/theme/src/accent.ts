// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

import {
  type InvalidColor,
  invalidReason,
  isRole,
  type ThemeColors,
} from "./colorReason";
import {
  compositeOver,
  contrastRatio,
  maxSrgbChroma,
  parseColor,
  toHex,
  toOklch,
} from "./contrast";
import {
  AA_NON_TEXT,
  AA_TEXT,
  type ContrastBackground,
  type ContrastPair,
  contrastPairs,
  measurePair,
  type ThemeColorRole,
} from "./contrastPairs";
import type { ThemeName } from "./names";
import {
  type ColorRoles,
  representativeBackdrops,
  themeValues,
} from "./tokenValues";

/**
 * The roles one accent color drives. `accentFill` and `selectedRow` are
 * derived from the accent and its tint and are not roles a host sets.
 */
export type AccentRole =
  | "accent"
  | "accentTint"
  | "accentContrast"
  | "focusRing"
  | "accentFill"
  | "selectedRow";

/** The roles derived for a filled control and a selected list row. */
type FillRole = "accentFill" | "selectedRow";

/** The roles the accent's search settles; the fill pair follows from them. */
type SearchedRole = Exclude<AccentRole, FillRole>;

/**
 * The background of a filled control and of a selected list row in one theme,
 * which a host's accent and colors decide and a host never sets.
 *
 * @beta Added in 0.5.0.
 */
export interface FillColors {
  /** The background of a filled control, as `#rrggbb`. */
  accentFill: string;
  /** The background of a selected list row, as `#rrggbb`. */
  selectedRow: string;
}

/**
 * How a role got its value: `given` is the accent as the host wrote it,
 * `moved` is the accent after its lightness changed to reach WCAG 2.2 AA, and
 * `derived` is a role worked out from the accent.
 */
export type DerivedSource = "given" | "moved" | "derived";

/** One role the resolver chose in one theme, and the value it uses. */
export interface DerivedRole {
  /** The theme the value is for. */
  theme: ThemeName;
  /** The role. */
  role: AccentRole;
  /** The color used, as `#rrggbb`. */
  value: string;
  /** How the value was reached. */
  source: DerivedSource;
}

/** The first pair that fails in a theme: what is measured and what it reaches. */
export interface AccentPair {
  /** The role drawn. */
  foreground: ThemeColorRole;
  /** What it sits on. */
  background: ContrastBackground;
  /** The ratio reached, unrounded. */
  ratio: number;
  /** The WCAG 2.2 AA minimum for this pair. */
  required: number;
}

/** A color that cannot reach WCAG 2.2 AA, and the nearest one that can. */
export interface AccentFailure {
  /** The theme it fails in. */
  theme: ThemeName;
  /** The role that fails. */
  role: AccentRole;
  /** The color as the host gave it. */
  value: string;
  /** The nearest color in lightness that passes, or `undefined` when none does. */
  nearest: string | undefined;
  /** The first pair that fails, or `undefined` when none could be found. */
  pair: AccentPair | undefined;
  /** A sentence that says what failed and the nearest passing color. */
  message: string;
}

/** The result of {@link resolveAccent}. */
export type AccentResolution =
  | {
      /** True: every theme asked for has an accent that holds. */
      ok: true;
      /** The roles to write for each theme asked for. A role the host set is not in it. */
      color: Record<ThemeName, Partial<ThemeColors>>;
      /**
       * The filled control and selected row for each theme asked for, worked
       * out from `color` over the host's own roles. Kept apart from `color`
       * because a host never sets them, so `color` stays a valid override.
       *
       * @beta Added in 0.5.0.
       */
      fill: Partial<Record<ThemeName, FillColors>>;
      /** Each role in `color` and `fill`, with how it was reached. */
      derived: DerivedRole[];
    }
  | {
      /** False: nothing is resolved. */
      ok: false;
      /** The accent when it cannot be read: not a string, unparseable, out of gamut or translucent. */
      invalid: InvalidColor[];
      /** The roles that cannot reach WCAG 2.2 AA, with the nearest color that does. */
      failures: AccentFailure[];
    };

const themeNames: readonly ThemeName[] = ["light", "dark"];
const ROLES: readonly SearchedRole[] = [
  "accent",
  "accentTint",
  "accentContrast",
  "focusRing",
];

/** Lightness is searched in steps this small, so the color found is the nearest to a thousandth. */
const LIGHTNESS_STEP = 0.001;

/** Which way a search tries first when both directions are as near: away from the page background. */
const PREFERRED_DIRECTION: Record<ThemeName, 1 | -1> = { light: -1, dark: 1 };

/** The pairs that involve one of the four roles: the only ones the accent can change. */
const GROUP_PAIRS: readonly ContrastPair[] = contrastPairs.filter((pair) =>
  touches(pair, ROLES),
);

/** The SDK's own roles in each theme, parsed once, so a search does not parse `oklch()` again. */
const DEFAULT_ROLES: Record<ThemeName, ColorRoles> = {
  light: exactRoles(themeValues.light.color),
  dark: exactRoles(themeValues.dark.color),
};

/** Each role as `rgb()` with its channels unrounded, so a search measures what the check does. */
function exactRoles(roles: ColorRoles): ColorRoles {
  return Object.fromEntries(
    Object.entries(roles).map(([role, color]) => {
      const { r, g, b, a } = parseColor(color);
      return [role, `rgb(${r} ${g} ${b} / ${a})`];
    }),
  ) as unknown as ColorRoles;
}

function touches(pair: ContrastPair, roles: readonly string[]): boolean {
  return roles.includes(pair.foreground) || roles.includes(pair.background);
}

/**
 * The color at this OKLCH position, with chroma cut to the sRGB gamut.
 * Exported for tests only: it is not part of the package's public surface.
 */
export function hexAt(lightness: number, chroma: number, hue: number): string {
  const l = Math.min(1, Math.max(0, lightness));
  const c = Math.min(chroma, maxSrgbChroma(l, hue));
  return toHex(parseColor(`oklch(${l} ${c} ${hue})`));
}

/** White or near black, whichever reads better on the accent. */
function onAccent(accent: string): string {
  const best = [
    DEFAULT_ROLES.light.accentContrast,
    DEFAULT_ROLES.dark.accentContrast,
  ].reduce((chosen, color) =>
    contrastRatio(color, accent) > contrastRatio(chosen, accent)
      ? color
      : chosen,
  );
  return toHex(parseColor(best));
}

/**
 * The roles an accent drives in one theme, unmoved. The tint keeps the SDK's
 * own lightness and chroma, in the accent's hue, and the focus ring is the
 * accent.
 */
function deriveRoles(
  theme: ThemeName,
  accent: string,
): Record<SearchedRole, string> {
  const { chroma, hue } = toOklch(parseColor(accent));
  const tint = toOklch(parseColor(DEFAULT_ROLES[theme].accentTint));
  return {
    accent,
    accentTint: hexAt(tint.lightness, Math.min(tint.chroma, chroma), hue),
    accentContrast: onAccent(accent),
    focusRing: accent,
  };
}

/** The contrast of a role on an opaque background, with a translucent role as it is seen over it. */
function seenContrast(role: string, background: string): number {
  return contrastRatio(compositeOver(role, background), background);
}

/**
 * Whether a filled control's background holds WCAG 2.2 AA: the text on it at
 * 4.5:1, and the control at 3:1 against the surface and the raised surface
 * flattened over every representative backdrop.
 */
function fillHolds(roles: ColorRoles, fill: string): boolean {
  if (seenContrast(roles.accentContrast, fill) < AA_TEXT) {
    return false;
  }
  return (["surface", "surfaceRaised"] as const).every((surface) =>
    Object.values(representativeBackdrops).every(
      (backdrop) =>
        contrastRatio(fill, compositeOver(roles[surface], backdrop)) >=
        AA_NON_TEXT,
    ),
  );
}

/**
 * Whether a selected row's background holds WCAG 2.2 AA: text, muted text and
 * the accent on it at 4.5:1, and the control edge at 3:1.
 */
function rowHolds(roles: ColorRoles, row: string): boolean {
  return (
    (["text", "textMuted", "accent"] as const).every(
      (role) => seenContrast(roles[role], row) >= AA_TEXT,
    ) && seenContrast(roles.controlBoundary, row) >= AA_NON_TEXT
  );
}

/**
 * The selected row's starting color in the dark theme: the SDK's own row at
 * its lightness and chroma in the accent's hue, with the chroma capped at the
 * accent's, as the tint is derived.
 */
function rowStart(accent: string): string {
  const step = toOklch(parseColor(DEFAULT_ROLES.dark.selectedRow));
  const { chroma, hue } = toOklch(parseColor(accent));
  return hexAt(step.lightness, Math.min(step.chroma, chroma), hue);
}

/**
 * The filled control's starting color in the dark theme: the SDK's own fill
 * step in the accent's hue. Its chroma is the step's, scaled down by how far
 * the accent's falls short of the SDK's dark accent, so the SDK's own accent
 * gives the SDK's own fill and a grayer accent a grayer one. A plain cap at the
 * accent's chroma, as the row has, would gray the fill for the SDK's own pale
 * accent too.
 */
function fillStart(accent: string): string {
  const step = toOklch(parseColor(DEFAULT_ROLES.dark.accentFill));
  const sdkAccent = toOklch(parseColor(DEFAULT_ROLES.dark.accent));
  const { chroma, hue } = toOklch(parseColor(accent));
  const share = Math.min(1, chroma / sdkAccent.chroma);
  return hexAt(step.lightness, step.chroma * share, hue);
}

/**
 * The roles the filled control and selected row are measured against in each
 * theme: when a host writes one of them, the pair is worked out again. In
 * light the pair is the accent and its tint; in dark the tint plays no part.
 * Internal to the package.
 */
export const FILL_INPUTS: Readonly<
  Record<ThemeName, readonly (keyof ThemeColors)[]>
> = {
  light: ["accent", "accentTint"],
  dark: [
    "accent",
    "accentContrast",
    "surface",
    "surfaceRaised",
    "text",
    "textMuted",
    "controlBoundary",
  ],
};

/**
 * The refusal when no lightness of the filled control or the selected row
 * holds in a theme, worded the same on every path. Internal to the package.
 */
export function fillFailure(
  theme: ThemeName,
  role: FillRole,
  accent: string,
): AccentFailure {
  return failure(theme, role, accent, undefined, undefined);
}

/**
 * The background of a filled control and of a selected list row in one theme,
 * from that theme's roles as they will be written. In light they are the
 * accent and its tint, so a host's override of either flows through. In dark
 * one pale accent cannot serve them, so each is the SDK's own step in the
 * accent's hue, moved in lightness to the nearest value that holds WCAG 2.2 AA
 * against the roles around it. When no lightness holds, the role that fails.
 * Internal to the package: `createThemeStylesheet` and {@link resolveAccent}
 * share it.
 */
export function fillRolesFor(
  theme: ThemeName,
  roles: ColorRoles,
): FillColors | FillRole {
  if (theme === "light") {
    return {
      accentFill: toHex(parseColor(roles.accent)),
      selectedRow: toHex(parseColor(roles.accentTint)),
    };
  }
  const accentFill = nearestHolding(fillStart(roles.accent), theme, (color) =>
    fillHolds(roles, color),
  );
  const selectedRow = nearestHolding(rowStart(roles.accent), theme, (color) =>
    rowHolds(roles, color),
  );
  if (accentFill === undefined) {
    return "accentFill";
  }
  return selectedRow === undefined
    ? "selectedRow"
    : { accentFill, selectedRow };
}

/**
 * The pairs that fail in one theme, one at a time, among those that involve
 * one of `only` (the four roles when it is left out). It measures this theme
 * alone, with `set` over the SDK's own roles.
 */
function* failedPairs(
  theme: ThemeName,
  set: Partial<ThemeColors>,
  only: readonly string[] = ROLES,
): Generator<AccentPair> {
  const roles = { ...DEFAULT_ROLES[theme], ...set } as ColorRoles;
  for (const pair of GROUP_PAIRS) {
    if (!touches(pair, only)) {
      continue;
    }
    for (const backdrop of pair.backdrops.length === 0
      ? [undefined]
      : pair.backdrops) {
      const ratio = measurePair(roles, pair, backdrop);
      if (ratio < pair.required) {
        yield {
          foreground: pair.foreground,
          background: pair.background,
          ratio,
          required: pair.required,
        };
      }
    }
  }
}

function holds(
  theme: ThemeName,
  set: Partial<ThemeColors>,
  only?: readonly string[],
): boolean {
  return failedPairs(theme, set, only).next().done === true;
}

/**
 * The color nearest in lightness to `start` that `holds`, trying `start`
 * itself first. Hue stays and chroma is cut to the sRGB gamut. A linear scan,
 * on purpose: what passes is not a single band, because the text on the accent
 * switches between white and near black.
 * Exported for tests only: it is not part of the package's public surface.
 */
export function nearestHolding(
  start: string,
  theme: ThemeName,
  accepts: (color: string) => boolean,
): string | undefined {
  if (accepts(start)) {
    return start;
  }
  const { lightness, chroma, hue } = toOklch(parseColor(start));
  const first = PREFERRED_DIRECTION[theme];
  const tried = new Set([start]);
  for (let step = 1; step * LIGHTNESS_STEP <= 1; step += 1) {
    for (const direction of [first, -first]) {
      const color = hexAt(
        lightness + direction * step * LIGHTNESS_STEP,
        chroma,
        hue,
      );
      if (!tried.has(color)) {
        tried.add(color);
        if (accepts(color)) {
          return color;
        }
      }
    }
  }
  return undefined;
}

function describePair(pair: AccentPair): string {
  return `${pair.foreground} on ${pair.background} reaches ${pair.ratio.toFixed(2)}:1 where ${pair.required}:1 is needed`;
}

function failure(
  theme: ThemeName,
  role: AccentRole,
  value: string,
  nearest: string | undefined,
  pair: AccentPair | undefined,
): AccentFailure {
  const message =
    nearest === undefined
      ? `No lightness of ${value} reaches WCAG 2.2 AA for the ${role} in the ${theme} theme${pair === undefined ? "" : `: ${describePair(pair)}`}.`
      : `The ${role} ${value} in the ${theme} theme is below WCAG 2.2 AA. The nearest color that passes is ${nearest}.`;
  return { theme, role, value, nearest, pair, message };
}

/** What the resolver found for one theme. */
interface ThemeResolution {
  roles: Partial<Record<AccentRole, string>>;
  source: DerivedSource;
  failures: AccentFailure[];
}

/**
 * Settles one theme. `fixed` holds the roles the host set, which are never
 * moved: the accent is searched only when the host left it out. When it is
 * set, it drives the theme's derivation and is only checked.
 */
function resolveAccentTheme(
  theme: ThemeName,
  given: string,
  fixed: Partial<ThemeColors>,
): ThemeResolution {
  const start = fixed.accent ?? given;
  const settled = nearestHolding(start, theme, (color) =>
    holds(theme, { ...deriveRoles(theme, color), ...fixed, accent: color }),
  );
  if (
    settled !== undefined &&
    (fixed.accent === undefined || settled === start)
  ) {
    return {
      roles: deriveRoles(theme, settled),
      source: settled === given ? "given" : "moved",
      failures: [],
    };
  }
  return {
    roles: {},
    source: "derived",
    failures: explainFailure(theme, start, fixed),
  };
}

/**
 * The order roles the host set are blamed in. A pair that fails between two of
 * them is put right on the role that depends on the accent, so the brand
 * color is only blamed when the rest cannot fix it.
 */
const BLAME_ORDER: readonly SearchedRole[] = [
  "accentContrast",
  "accentTint",
  "focusRing",
  "accent",
];

/**
 * Names what fails in a theme that cannot be settled: each role the host set
 * that fails, with the nearest color that fixes it given the roles already
 * put right. When none of those fails, the pair that does: a derived role
 * against a color the host set outside the four, which no lightness of the
 * accent fixes.
 */
function explainFailure(
  theme: ThemeName,
  start: string,
  fixed: Partial<ThemeColors>,
): AccentFailure[] {
  const found: AccentFailure[] = [];
  const now = { ...fixed };
  for (const role of BLAME_ORDER) {
    const value = fixed[role];
    if (value === undefined) {
      continue;
    }
    const set = (color: string): Partial<ThemeColors> => ({
      ...deriveRoles(theme, role === "accent" ? color : (now.accent ?? start)),
      ...now,
      [role]: color,
    });
    const accepts = (color: string): boolean =>
      holds(theme, set(color), [role]);
    if (accepts(value)) {
      continue;
    }
    const nearest = nearestHolding(value, theme, accepts);
    const pair = failedPairs(theme, set(value), [role]).next().value;
    found.push(failure(theme, role, value, nearest, pair));
    if (nearest !== undefined) {
      now[role] = nearest;
    }
  }
  if (found.length > 0) {
    return found;
  }
  const baseline = { ...deriveRoles(theme, start), ...fixed, accent: start };
  const pair = failedPairs(theme, baseline).next().value;
  return [failure(theme, "accent", start, undefined, pair)];
}

/** The explicit roles that can be measured: known roles with valid, opaque-where-needed colors. */
function usable(
  explicit: Partial<ThemeColors> | undefined,
): Partial<ThemeColors> {
  return Object.fromEntries(
    Object.entries(explicit ?? {}).filter(
      ([role, color]) => isRole(role) && invalidReason(role, color) === null,
    ),
  ) as Partial<ThemeColors>;
}

/** The accent as `#rrggbb`, or why it cannot be read. */
function readAccent(
  accent: unknown,
): { given: string } | { invalid: InvalidColor[] } {
  const reason = invalidReason("accent", accent);
  return reason === null
    ? { given: toHex(parseColor(accent as string)) }
    : { invalid: [{ theme: null, role: "accent", value: accent, reason }] };
}

/** What {@link resolveAccent} takes besides the accent. Both members are optional. */
export interface ResolveAccentOptions {
  /** The roles the host set for each theme. Left out, none. */
  explicit?: Partial<Record<ThemeName, Partial<ThemeColors>>>;
  /**
   * The themes to resolve; a name that is not `light` or `dark` is ignored.
   * Left out, both; the runtime route passes the one that changed, so a theme
   * change does not search the other.
   */
  themes?: readonly ThemeName[];
}

/**
 * Resolves one accent color into the roles it drives, and checks each
 * against WCAG 2.2 AA with the same pairs and backdrops as
 * {@link checkThemeContrast}.
 *
 * The accent is used as given in a theme where it passes with its derived
 * roles: the tint (the SDK's own lightness and chroma, in the accent's hue),
 * the text on the accent (white or near black, whichever reads better) and the
 * focus ring (the accent). Where it does not pass, its lightness moves to the
 * nearest value that does, with the hue kept and the chroma cut to the sRGB
 * gamut, and `derived` says so. A role the host set in `explicit` is never
 * moved and is not in the result: it is checked, and a failure is refused with
 * the nearest passing color named. A host-set accent drives its own theme's
 * derivation. When no lightness passes, the failure has no `nearest` and names
 * the pair that fails.
 *
 * Pure, and total for input of the declared types: the same input gives the
 * same result. An `explicit` color that cannot be read, or a role that is not
 * one a host may set, is left out: {@link checkThemeContrast} reports it. Only
 * the pairs that involve the four roles are judged here; the caller checks the
 * whole theme.
 *
 * @param accent - The brand color: hex, `rgb()` or `oklch()`, opaque and inside sRGB.
 * @param options - See {@link ResolveAccentOptions}. Left out, no role is
 *   set by the host and both themes are resolved.
 * @returns The roles to use and how each was reached, or why it was refused.
 */
export function resolveAccent(
  accent: unknown,
  options: ResolveAccentOptions = {},
): AccentResolution {
  const { explicit = {}, themes = themeNames } = options ?? {};
  const searched = resolveSearched(accent, explicit, themes);
  if (!searched.ok) {
    return searched;
  }
  const { color, derived } = searched;
  const fill: Partial<Record<ThemeName, FillColors>> = {};
  const failures: AccentFailure[] = [];
  for (const theme of themeNames.filter((name) => themes.includes(name))) {
    const fixed = usable(explicit[theme]);
    const roles = { ...themeValues[theme].color, ...fixed, ...color[theme] };
    const result = fillRolesFor(theme, roles);
    if (typeof result === "string") {
      failures.push(fillFailure(theme, result, roles.accent));
      continue;
    }
    fill[theme] = result;
    for (const role of ["accentFill", "selectedRow"] as const) {
      derived.push({ theme, role, value: result[role], source: "derived" });
    }
  }
  return failures.length > 0
    ? { ok: false, invalid: [], failures }
    : { ok: true, color, fill, derived };
}

/** What {@link resolveSearched} settles: the accent's roles without the fill pair. */
type SearchedResolution =
  | {
      ok: true;
      color: Record<ThemeName, Partial<ThemeColors>>;
      derived: DerivedRole[];
    }
  | Extract<AccentResolution, { ok: false }>;

/**
 * The four roles the accent drives in each theme asked for, searched and
 * checked as {@link resolveAccent} describes, without the fill pair.
 */
function resolveSearched(
  accent: unknown,
  explicit: Partial<Record<ThemeName, Partial<ThemeColors>>>,
  themes: readonly ThemeName[],
): SearchedResolution {
  const read = readAccent(accent);
  if ("invalid" in read) {
    return { ok: false, invalid: read.invalid, failures: [] };
  }
  const color: Record<ThemeName, Partial<ThemeColors>> = {
    light: {},
    dark: {},
  };
  const derived: DerivedRole[] = [];
  const failures: AccentFailure[] = [];
  // Walk the known names, never the caller's list, so only `light` and `dark`
  // can be used as a key below.
  for (const theme of themeNames.filter((name) => themes.includes(name))) {
    const fixed = usable(explicit[theme]);
    const result = resolveAccentTheme(theme, read.given, fixed);
    failures.push(...result.failures);
    const written: Partial<ThemeColors> = {};
    for (const role of ROLES) {
      const value = result.roles[role];
      if (value !== undefined && fixed[role] === undefined) {
        written[role] = value;
        derived.push({
          theme,
          role,
          value,
          source: role === "accent" ? result.source : "derived",
        });
      }
    }
    color[theme] = written;
  }
  return failures.length > 0
    ? { ok: false, invalid: [], failures }
    : { ok: true, color, derived };
}

/**
 * The roles a valid accent drives in one theme: the resolved ones, or, when it
 * cannot be resolved, the unmoved derivation, so a check can measure what
 * fails. A role the host set is left out. Internal to the package.
 */
export function accentRolesFor(
  theme: ThemeName,
  accent: string,
  explicit: Partial<ThemeColors> | undefined,
): Partial<ThemeColors> {
  // The fill pair is not a role the check measures, so it cannot refuse here.
  const resolution = resolveSearched(accent, { [theme]: explicit }, [theme]);
  if (resolution.ok) {
    return resolution.color[theme];
  }
  const fixed = usable(explicit);
  const unmoved = deriveRoles(theme, toHex(parseColor(accent)));
  return Object.fromEntries(
    Object.entries(unmoved).filter(([role]) => !(role in fixed)),
  ) as Partial<ThemeColors>;
}
