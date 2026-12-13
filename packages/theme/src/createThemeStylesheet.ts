// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

import {
  type AccentFailure,
  type DerivedRole,
  FILL_INPUTS,
  type FillColours,
  fillFailure,
  fillRolesFor,
  resolveAccent,
} from "./accent";
import {
  type ContrastFinding,
  checkThemeContrast,
  type ThemeContrastCheck,
  type ThemeOverride,
} from "./checkThemeContrast";
import type {
  InvalidColour,
  InvalidColourReason,
  ThemeColours,
} from "./colourReason";
import { compositeOver, parseColour, toHex } from "./contrast";
import { readFontFamily } from "./fontFamily";
import type { ThemeName } from "./names";
import { readShape, SHAPE_RADIUS_ROLES } from "./shape";
import { surfaceBlurSupported, tokens } from "./tokens.css";
import {
  colourRoleNames,
  fontFamily as sdkFontFamily,
  themeValues,
} from "./tokenValues";

/** Where a theme override applies. */
export interface ThemeStylesheetOptions {
  /**
   * The selector of the element that wraps the SDK's interface, written as
   * `:root`, `#id` or `.class` with an ASCII name. It must be an element the
   * host owns and puts around the map: the SDK adds no markup or attribute of
   * its own for this. The theme is read from `data-theme` on the scope element
   * when it has one, as the element a map is mounted on does, and otherwise
   * from the root element, which is where the SDK sets it for a page. A theme
   * change reaches the scope without any script. The scope element's own
   * `data-theme` must be `light`, `dark` or absent: any other value matches no
   * context, so the host's colours do not apply.
   *
   * A `#id` or `.class` scope is matched as a descendant of `:root`, so a class
   * on `<html>` itself does nothing: use `:root` to theme the whole page.
   *
   * Two maps on one page take two scopes and two calls.
   */
  scope: string;
}

/** A theme override that was accepted: the stylesheet and what was measured. */
export interface ThemeStylesheetCreated {
  /** True: the override passed and `css` holds the stylesheet. */
  ok: true;
  /**
   * The stylesheet text, to serve as a same-origin file. It is empty when the
   * override sets no colour, font or shape.
   */
  css: string;
  /**
   * One finding for each pair, theme and backdrop, measured on the colours
   * written to `css` with the surface as written (translucent). Every one
   * passes. The opaque surfaces written for reduced transparency are checked
   * as well, and a failure there refuses the theme, so no finding for them is
   * listed here.
   */
  findings: ContrastFinding[];
  /**
   * Each role the `accent` shorthand chose, in each theme, with the value
   * written and whether it is the accent as given, the accent moved to reach
   * AA, or derived from it; and the filled control and selected row
   * (`accentFill`, `selectedRow`) in each theme where they were written,
   * from the shorthand or from roles set under `colour`. Empty when neither
   * is set.
   */
  derived: DerivedRole[];
}

/** A theme override that was refused, with the reasons and no stylesheet. */
export interface ThemeStylesheetRefused {
  /** False: nothing was written. */
  ok: false;
  /** Always `undefined`: a refused theme produces no CSS. */
  css: undefined;
  /**
   * The pairs that could be measured, passing and failing. Where a colour
   * or the scope could not be used, the pairs that depend on a colour are
   * missing, as in {@link checkThemeContrast}.
   */
  findings: ContrastFinding[];
  /**
   * The colours and keys that could not be used, and why. A `fontFamily` that
   * could not be used is listed here with the role `fontFamily` and no theme:
   * the reason is `malformed` when it is not a string and `unparseable` when
   * it is anything but a list of family names (see
   * {@link ThemeOverride.fontFamily}).
   */
  invalid: InvalidColour[];
  /** True when `scope` is not `:root`, `#id` or `.class`, or could not be read. */
  invalidScope: boolean;
  /**
   * The accent roles that cannot reach WCAG 2.2 AA, each with the nearest
   * colour that does, or none when no lightness passes (see
   * {@link resolveAccent}). Empty unless `accent` is set and it, or a role the
   * host set beside it, fails, in which case `findings` measure the accent
   * unmoved; or unless no filled control or selected row holds against the
   * roles the host set, named by `accentFill` or `selectedRow`.
   */
  failures: AccentFailure[];
}

/** The result of {@link createThemeStylesheet}. */
export type ThemeStylesheet = ThemeStylesheetCreated | ThemeStylesheetRefused;

/** A colour set for one theme, as the roles the host chose. */
type ColourSet = Partial<ThemeColours>;

const themeNames: readonly ThemeName[] = ["light", "dark"];

/** `:root`, `#id` or `.class`, with an ASCII name. Nothing else can be a scope. */
const SCOPE_PATTERN = /^(?::root|[#.][A-Za-z_][A-Za-z0-9_-]*)$/;

/**
 * High-contrast and forced-colours users keep the SDK's own values, so every
 * rule is written inside these conditions. A browser that does not know a
 * feature treats the negated condition as false, and so does not apply the
 * override either.
 */
const HIGH_CONTRAST_GUARDS = [
  "(not (prefers-contrast: more))",
  "(not (forced-colors: active))",
];

const REDUCED_TRANSPARENCY = "(prefers-reduced-transparency: reduce)";
const BLUR_UNSUPPORTED = `@supports not (${surfaceBlurSupported})`;

/** The surfaces that are translucent by default and so get an opaque form. */
const surfaceRoles = ["surface", "surfaceRaised"] as const;

/** A place a theme applies: where its attribute is, and the media it needs. */
interface Context {
  /** The part of the selector that matches the root element. */
  rootState: string;
  /**
   * The part of the selector that matches the scope element. An element that
   * has a `data-theme` of its own, as a mounted map does, is in that theme
   * whatever the root element says.
   */
  scopeState: string;
  /** Whether the scope element's own attribute names the theme. The root scope has none. */
  own: boolean;
  /** Media conditions the context needs, ahead of the guards. */
  media: readonly string[];
}

const NO_ATTRIBUTE = ":not([data-theme])";

/**
 * The places a theme can come from: the root element's attribute, the device
 * when the root has none, and the scope element's own attribute. They never
 * overlap, so a role set for one theme cannot show in the other: a
 * declaration on the scope element would otherwise beat the SDK's own value
 * however the theme was chosen. The first two apply only while the scope has
 * no attribute of its own, so a map showing one theme never takes the colours
 * of the page's other.
 */
const contexts: Record<ThemeName, readonly Context[]> = {
  light: [
    {
      rootState: '[data-theme="light"]',
      scopeState: NO_ATTRIBUTE,
      own: false,
      media: [],
    },
    {
      rootState: NO_ATTRIBUTE,
      scopeState: NO_ATTRIBUTE,
      own: false,
      media: ["(not (prefers-color-scheme: dark))"],
    },
    { rootState: "", scopeState: '[data-theme="light"]', own: true, media: [] },
  ],
  dark: [
    {
      rootState: '[data-theme="dark"]',
      scopeState: NO_ATTRIBUTE,
      own: false,
      media: [],
    },
    {
      rootState: NO_ATTRIBUTE,
      scopeState: NO_ATTRIBUTE,
      own: false,
      media: ["(prefers-color-scheme: dark)"],
    },
    { rootState: "", scopeState: '[data-theme="dark"]', own: true, media: [] },
  ],
};

function readScope(options: ThemeStylesheetOptions): string | undefined {
  try {
    const { scope } = options;
    return typeof scope === "string" && SCOPE_PATTERN.test(scope)
      ? scope
      : undefined;
  } catch {
    return undefined;
  }
}

/** The custom property a `var(--name)` token reference points at. */
function customPropertyName(reference: string): string {
  const name = /^var\((--[\w-]+)\)$/.exec(reference)?.[1];
  if (name === undefined) {
    throw new Error(`Unexpected token reference: ${reference}`);
  }
  return name;
}

/** The custom property behind a colour role, taken from the built contract. */
function propertyName(role: keyof ThemeColours): string {
  return customPropertyName(tokens.colour[role]);
}

/** Writes every colour the host gave as `#rrggbb` or `#rrggbbaa`. */
function normalise(override: ThemeOverride): Record<ThemeName, ColourSet> {
  const sets: Record<ThemeName, ColourSet> = { light: {}, dark: {} };
  for (const theme of themeNames) {
    for (const [role, value] of Object.entries(
      override.colour?.[theme] ?? {},
    )) {
      if (value !== undefined) {
        Object.assign(sets[theme], { [role]: toHex(parseColour(value)) });
      }
    }
  }
  return sets;
}

/** The colour flattened over the theme's page background, which a host cannot change. */
function flatten(theme: ThemeName, colour: string): string {
  return toHex(compositeOver(colour, themeValues[theme].colour.pageBackground));
}

/** The roles one theme writes: the host's and the accent's, and the fill pair. */
type WrittenSet = ColourSet & Partial<FillColours>;

/** What one theme writes: the colours, and the opaque surfaces for where blur is off. */
interface ThemeColourSets {
  colours: WrittenSet;
  opaque: ColourSet;
}

/**
 * Derives the opaque surfaces by flattening each translucent surface the host
 * set over the page background, and defaults the inner focus ring to the
 * opaque surface so the two-tone ring follows a changed surface.
 */
function derive(theme: ThemeName, set: ColourSet): ThemeColourSets {
  const opaque: ColourSet = {};
  for (const role of surfaceRoles) {
    const colour = set[role];
    if (colour !== undefined) {
      opaque[role] = flatten(theme, colour);
    }
  }
  const colours = { ...set };
  if (opaque.surface !== undefined && set.focusRingInner === undefined) {
    colours.focusRingInner = opaque.surface;
  }
  return { colours, opaque };
}

function checkSets(sets: Record<ThemeName, ColourSet>): ThemeContrastCheck {
  return checkThemeContrast({ colour: sets });
}

function declarationsOf(set: WrittenSet): string[] {
  return colourRoleNames.flatMap((role) => {
    const value = (set as Partial<Record<string, string>>)[role];
    return value === undefined
      ? []
      : [`${propertyName(role as keyof ThemeColours)}: ${value};`];
  });
}

/** One rule, wrapped in the at-rules around it, each nested in the one before. */
function renderRule(
  [outer, ...inner]: readonly string[],
  selector: string,
  declarations: readonly string[],
): string {
  if (outer !== undefined) {
    const body = renderRule(inner, selector, declarations)
      .split("\n")
      .map((line) => `  ${line}`);
    return [`${outer} {`, ...body, "}"].join("\n");
  }
  return [
    `${selector} {`,
    ...declarations.map((declaration) => `  ${declaration}`),
    "}",
  ].join("\n");
}

/**
 * The selector for a context. The root scope is written twice over so it
 * outranks the SDK's own rules on the same element whatever the link order.
 */
function selectorFor(
  scope: string,
  { rootState, scopeState }: Pick<Context, "rootState" | "scopeState"> = {
    rootState: "",
    scopeState: "",
  },
): string {
  return scope === ":root"
    ? `:root:root${rootState}`
    : `:root${rootState} ${scope}${scopeState}`;
}

function mediaRule(context: Context, ...extra: string[]): string {
  return `@media ${[...context.media, ...extra, ...HIGH_CONTRAST_GUARDS].join(" and ")}`;
}

/** The rules for one theme: its colours, then its opaque surfaces where blur is off. */
function renderTheme(
  theme: ThemeName,
  scope: string,
  { colours, opaque }: ThemeColourSets,
): string[] {
  const rules: string[] = [];
  const places = contexts[theme].filter(
    (context) => !context.own || scope !== ":root",
  );
  for (const context of places) {
    const selector = selectorFor(scope, context);
    const base = declarationsOf(colours);
    const flat = declarationsOf(opaque);
    if (base.length > 0) {
      rules.push(renderRule([mediaRule(context)], selector, base));
    }
    if (flat.length > 0) {
      rules.push(
        renderRule([mediaRule(context), BLUR_UNSUPPORTED], selector, flat),
        renderRule([mediaRule(context, REDUCED_TRANSPARENCY)], selector, flat),
      );
    }
  }
  return rules;
}

/** The declarations the non-colour fields write, or why one was refused. */
interface StaticReading {
  declarations: string[];
  invalid: InvalidColour[];
}

/** One field of an override that may be anything, or `undefined` when it has none. */
function fieldOf(
  override: unknown,
  key: "accent" | "fontFamily" | "shape",
): unknown {
  return typeof override === "object" && override !== null
    ? (override as Record<string, unknown>)[key]
    : undefined;
}

function refusedField(
  role: "fontFamily" | "shape",
  value: unknown,
  reason: InvalidColourReason,
): StaticReading {
  return {
    declarations: [],
    invalid: [{ theme: null, role, value, reason }],
  };
}

/**
 * Reads `fontFamily`. The list is written with the SDK's own stack after it,
 * so a face the host's font lacks falls back to the SDK's choice rather than
 * the browser's default.
 */
function readFont(value: unknown): StaticReading {
  if (value === undefined) {
    return { declarations: [], invalid: [] };
  }
  const reading = readFontFamily(value);
  if (!reading.ok) {
    return refusedField(
      "fontFamily",
      value,
      reading.reason === "not-a-string" ? "malformed" : "unparseable",
    );
  }
  return {
    declarations: [
      `${customPropertyName(tokens.type.family)}: ${reading.value}, ${sdkFontFamily};`,
    ],
    invalid: [],
  };
}

/** Reads `shape`: the four radii of a preset, written through the radius tokens. */
function readShapeField(value: unknown): StaticReading {
  if (value === undefined) {
    return { declarations: [], invalid: [] };
  }
  const reading = readShape(value);
  if (!reading.ok) {
    return refusedField("shape", value, reading.reason);
  }
  const { radii } = reading;
  return {
    declarations:
      radii === undefined
        ? []
        : SHAPE_RADIUS_ROLES.map(
            (role) =>
              `${customPropertyName(tokens.radius[role])}: ${radii[role]};`,
          ),
    invalid: [],
  };
}

/** Reads the fields that are not colours: the font family and the shape. */
function readStaticFields(override: unknown): StaticReading {
  const readings = [
    readFont(fieldOf(override, "fontFamily")),
    readShapeField(fieldOf(override, "shape")),
  ];
  return {
    declarations: readings.flatMap((reading) => reading.declarations),
    invalid: readings.flatMap((reading) => reading.invalid),
  };
}

/** The rule that sets the font and the corners once for the scope, in every theme. */
function renderStatic(scope: string, declarations: string[]): string[] {
  if (declarations.length === 0) {
    return [];
  }
  return [renderRule([], selectorFor(scope), declarations)];
}

function refused(
  findings: ContrastFinding[],
  invalid: InvalidColour[],
  invalidScope: boolean,
  failures: AccentFailure[] = [],
): ThemeStylesheetRefused {
  const result: ThemeStylesheetRefused = {
    ok: false,
    css: undefined,
    findings,
    invalid,
    invalidScope,
    failures,
  };
  return result;
}

/**
 * Generates the stylesheet that applies a colour override to the SDK's
 * interface inside `options.scope`, or refuses.
 *
 * The host serves the result as a same-origin file, linked after the SDK's
 * own stylesheet: it holds no inline style, needs no nonce and shows no flash
 * under a strict policy. The names it writes are the stable `--mapcairn-…`
 * names of the built `tokens`, so a file generated on a `1.x` release keeps
 * applying through `1.x`, and the host never writes one.
 *
 * A theme below WCAG 2.2 AA is refused: the result carries the findings and
 * no CSS, so a host fixes its colours first. The check measures the colours
 * as written to the stylesheet, with the inner focus ring and the opaque
 * surfaces derived. The opaque surface is the surface flattened over the
 * theme's page background, used where `backdrop-filter` is not supported and
 * under `prefers-reduced-transparency`. The page background, the map overlay
 * roles and the data palette are not overridable.
 *
 * Every rule is written for `(not (prefers-contrast: more))` and
 * `(not (forced-colors: active))`, so high-contrast and forced-colours users
 * keep the SDK's own values. A colour is written back as `#rrggbb` or
 * `#rrggbbaa`, parsed with the same strict reader as
 * {@link checkThemeContrast}, so nothing else can enter the stylesheet.
 *
 * `accent` is one brand colour for both themes. The tint, the text on the
 * accent and the focus ring are derived from it, and in a theme where it falls
 * below AA its lightness moves to the nearest value that passes, with the hue
 * kept. The filled control and selected row are written whenever a theme sets
 * a role they are measured against: in light the accent and its tint, in dark
 * a stronger fill and a deeper row in the accent's hue that hold AA.
 * `derived` on the result lists each role and the value written. A role
 * set in `colour` is never moved: a failing one refuses the override, and
 * `failures` names the nearest colour that passes (see {@link resolveAccent}).
 *
 * `shape` (`square`, `default` or `round`) sets the pill, sheet, control and
 * inner radii once for the scope, in the same rule as the font. `default`
 * writes nothing. The circular role stays circular and the round preset keeps
 * the search pill a pill. Any other value refuses the override, listed in
 * `invalid` with the role `shape`. The browser tests check every chrome state
 * at phone, tablet and desktop sizes in both themes for each preset, so
 * nothing overlaps and no corner cuts text, an icon, a field or a focus ring.
 *
 * `fontFamily` is written once for the scope, outside those conditions, since
 * a typeface does not change with the theme or with high contrast. It must be
 * a list of plain family names and generic families; anything else refuses the
 * override, listed in `invalid`. The SDK's own stack follows the list as its
 * fallback. The host loads the font file: it must be same-origin
 * or allowed by the host's `font-src`, and the stylesheet must be linked,
 * because a strict policy blocks an inline `<style>`. How wide a font is
 * cannot be known here, so the layout holds instead: the browser tests put a
 * deliberately wide face on the chrome and check that no control gets smaller
 * and nothing overlaps. Text in a control may be cut short.
 *
 * Total: it never throws.
 *
 * @param override - The accent or the colours to change, per theme, and the font family.
 * @param options - The scope to apply them in.
 * @returns The stylesheet and the findings, or the reasons it was refused.
 */
export function createThemeStylesheet(
  override: ThemeOverride,
  options: ThemeStylesheetOptions,
): ThemeStylesheet {
  const scope = readScope(options);
  try {
    const initial = checkThemeContrast(override);
    const fields = readStaticFields(override);
    const invalid = [...initial.invalid, ...fields.invalid];
    if (invalid.length > 0 || scope === undefined) {
      return refused(initial.findings, invalid, scope === undefined);
    }
    return create(override, scope, fields.declarations, initial.findings);
  } catch {
    return refused(
      [],
      [{ theme: null, role: "colour", value: undefined, reason: "unreadable" }],
      scope === undefined,
    );
  }
}

/**
 * Adds the filled control and selected row to each theme whose colours write
 * one of the roles the pair is measured against (`FILL_INPUTS`), worked out
 * from those colours over the SDK's own, so the accent shorthand and a
 * role-by-role override give the same pair. Returns the sets with the pair,
 * the `derived` entries for what it wrote, and a failure for each theme where
 * no lightness holds.
 */
function withFills(sets: Record<ThemeName, ThemeColourSets>): {
  sets: Record<ThemeName, ThemeColourSets>;
  derived: DerivedRole[];
  failures: AccentFailure[];
} {
  const result = { ...sets };
  const derived: DerivedRole[] = [];
  const failures: AccentFailure[] = [];
  for (const theme of themeNames) {
    const { colours } = sets[theme];
    if (!FILL_INPUTS[theme].some((role) => colours[role] !== undefined)) {
      continue;
    }
    const roles = { ...themeValues[theme].colour, ...colours };
    const fills = fillRolesFor(theme, roles);
    if (typeof fills === "string") {
      failures.push(fillFailure(theme, fills, roles.accent));
      continue;
    }
    result[theme] = { ...sets[theme], colours: { ...colours, ...fills } };
    for (const role of ["accentFill", "selectedRow"] as const) {
      derived.push({ theme, role, value: fills[role], source: "derived" });
    }
  }
  return { sets: result, derived, failures };
}

/** The entries of the accent's `derived` list for the roles it searched, not the fill pair. */
function searchedOnly(derived: readonly DerivedRole[]): DerivedRole[] {
  return derived.filter(
    (entry) => entry.role !== "accentFill" && entry.role !== "selectedRow",
  );
}

function create(
  override: ThemeOverride,
  scope: string,
  fields: string[],
  initialFindings: ContrastFinding[],
): ThemeStylesheet {
  const sets = normalise(override);
  const accent = fieldOf(override, "accent");
  const resolution =
    accent === undefined
      ? undefined
      : resolveAccent(accent, {
          explicit: {
            light: derive("light", sets.light).colours,
            dark: derive("dark", sets.dark).colours,
          },
        });
  if (resolution?.ok === false) {
    return refused(
      initialFindings,
      resolution.invalid,
      false,
      resolution.failures,
    );
  }
  for (const theme of themeNames) {
    sets[theme] = { ...resolution?.colour[theme], ...sets[theme] };
  }
  const themeSets = {
    light: derive("light", sets.light),
    dark: derive("dark", sets.dark),
  };
  const check = checkSets({
    light: themeSets.light.colours,
    dark: themeSets.dark.colours,
  });
  const opaqueCheck = checkSets({
    light: { ...themeSets.light.colours, ...themeSets.light.opaque },
    dark: { ...themeSets.dark.colours, ...themeSets.dark.opaque },
  });
  const findings = [
    ...check.findings,
    ...opaqueCheck.findings.filter((finding) => !finding.passes),
  ];
  if (!check.passes || !opaqueCheck.passes) {
    return refused(findings, [...check.invalid, ...opaqueCheck.invalid], false);
  }
  const filled = withFills(themeSets);
  if (filled.failures.length > 0) {
    return refused(findings, [], false, filled.failures);
  }
  const css = [
    ...themeNames.flatMap((theme) =>
      renderTheme(theme, scope, filled.sets[theme]),
    ),
    ...renderStatic(scope, fields),
  ].join("\n");
  return {
    ok: true,
    css: css === "" ? css : `${css}\n`,
    findings,
    derived: [...searchedOnly(resolution?.derived ?? []), ...filled.derived],
  };
}
