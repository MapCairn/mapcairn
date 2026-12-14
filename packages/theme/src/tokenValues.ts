// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

import { compositeOver, toHex } from "./contrast";
import type { ThemeName, ZLayerName } from "./names";

/**
 * Every design-token value as plain typed data, with no vanilla-extract in
 * sight. `tokens.css.ts` turns this into CSS custom properties; the unit
 * tests (`contrast.test.ts`) and the documentation read it directly.
 *
 * Colours are `oklch()` strings so the palette is built from lightness steps
 * rather than hand-picked hex. Every colour stays inside the sRGB gamut, which
 * `contrast.test.ts` enforces so the contrast maths matches what any display
 * renders.
 */

/**
 * Neutral ramp with a faint cool tint (hue 250, chroma at most 0.012).
 * Steps run light to dark; the number is the usual 50 to 950 scale.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const neutral = {
  50: "oklch(0.975 0.003 250)",
  100: "oklch(0.955 0.004 250)",
  200: "oklch(0.915 0.005 250)",
  300: "oklch(0.86 0.007 250)",
  400: "oklch(0.74 0.009 250)",
  500: "oklch(0.62 0.011 250)",
  600: "oklch(0.53 0.012 250)",
  700: "oklch(0.44 0.012 250)",
  800: "oklch(0.34 0.011 250)",
  850: "oklch(0.28 0.01 250)",
  900: "oklch(0.22 0.01 250)",
  950: "oklch(0.17 0.008 250)",
} as const;

/**
 * The chrome's one accent: a clear blue at hue 255. Chroma follows the sRGB
 * gamut edge at each lightness, which is why it peaks in the middle of the
 * ramp. Step 600 is the light theme's map overlay blue and focus ring; 400 is
 * the dark theme's, light enough to show over Fiord, and its selection and
 * route; 700 is the light accent used for text and fills, and its selection
 * and route; 300 is the dark accent, 500 the dark filled control and 900 the
 * dark selected row.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const accent = {
  50: "oklch(0.97 0.013 255)",
  100: "oklch(0.93 0.032 255)",
  200: "oklch(0.87 0.06 255)",
  300: "oklch(0.8 0.095 255)",
  400: "oklch(0.74 0.125 255)",
  500: "oklch(0.66 0.17 255)",
  600: "oklch(0.55 0.175 255)",
  700: "oklch(0.46 0.15 255)",
  800: "oklch(0.39 0.125 255)",
  900: "oklch(0.32 0.095 255)",
} as const;

/** Red used only for errors and destructive actions. */
const red = {
  tintLight: "oklch(0.95 0.024 25)",
  textLight: "oklch(0.48 0.17 27)",
  tintDark: "oklch(0.3 0.07 25)",
  textDark: "oklch(0.82 0.095 25)",
} as const;

/**
 * The data palette: the colours data layers draw with, named by the slots
 * `@mapcairn/core` lets a layer definition use (`PALETTE_SLOTS`). Six-digit hex,
 * because the map engine and SVG `fill` attributes read it directly.
 *
 * The categorical colours are Okabe-Ito (without black, which vanishes on a
 * dark basemap). The ordinal ramp runs light to dark in the manner of
 * viridis, for ordered values such as magnitude. Every marker also has a
 * dark edge and white halo (`dataMarker`) and a shape or size, so colour is never the only signal.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const dataPalette = {
  orange: "#e69f00",
  "sky-blue": "#56b4e9",
  "bluish-green": "#009e73",
  yellow: "#f0e442",
  blue: "#0072b2",
  vermillion: "#d55e00",
  "reddish-purple": "#cc79a7",
  "ordinal-1": "#fde725",
  "ordinal-2": "#5ec962",
  "ordinal-3": "#21918c",
  "ordinal-4": "#3b528b",
  "ordinal-5": "#440154",
} as const;

/**
 * The two-tone edge of a data marker: a dark line just outside the fill, and
 * a white halo outside that. The same in both themes and on every basemap,
 * because a marker looks the same wherever it is drawn. On a light map the
 * dark edge shows the pale colours (yellow, the lightest ramp step); on a
 * dark surface the halo shows the dark ones (the darkest step). Plain hex,
 * because the map engine draws markers as bitmaps.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const dataMarker = {
  edge: "#1c2733",
  halo: "#ffffff",
  /** Width of the dark edge, in CSS pixels. */
  edgeWidth: 1,
  /** Width of the white halo outside the edge, in CSS pixels. */
  haloWidth: 1.5,
} as const;

/**
 * The roles a highlighted code sample is coloured by.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export interface SyntaxRoles {
  /** Keywords, tags and at-rules. */
  keyword: string;
  /** Strings, characters, attribute values and regular expressions. */
  string: string;
  /** Numbers, booleans and constants. */
  number: string;
  /** Comments, the lowest-emphasis role, which still holds 4.5:1. */
  comment: string;
  /** Function names and built-ins. */
  function: string;
  /** Class and type names, and selectors. */
  className: string;
  /** Properties and attribute names. */
  property: string;
  /** Brackets, commas and semicolons. */
  punctuation: string;
  /** Operators, entities and URLs. */
  operator: string;
}

/**
 * Syntax colours for code samples, by theme. They are for code only, a
 * documented set of their own beside the chrome's one accent: six muted hues (purple, green,
 * rust, gold and teal, with the accent blue for functions) and the neutral
 * ramp for comments, punctuation and operators. The background is not a role:
 * a code block sits on `surfaceRaised` over the page background. Every role
 * holds 4.5:1 on that and on the highlighted line's accent tint, in every
 * contrast set (`syntaxPalette.test.ts`).
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const syntaxPalette: Record<ThemeName, SyntaxRoles> = {
  light: {
    keyword: "oklch(0.45 0.12 305)",
    string: "oklch(0.45 0.09 155)",
    number: "oklch(0.47 0.1 40)",
    comment: "oklch(0.49 0.012 250)",
    function: accent[700],
    className: "oklch(0.45 0.08 200)",
    property: "oklch(0.45 0.08 100)",
    punctuation: neutral[700],
    operator: neutral[800],
  },
  dark: {
    keyword: "oklch(0.8 0.1 305)",
    string: "oklch(0.82 0.1 155)",
    number: "oklch(0.82 0.1 40)",
    comment: neutral[400],
    function: accent[300],
    className: "oklch(0.82 0.08 200)",
    property: "oklch(0.84 0.09 100)",
    punctuation: neutral[300],
    operator: neutral[200],
  },
};

/**
 * Backdrops that surface contrast is measured over. A translucent surface
 * takes on whatever map is under it, so tests composite over both extremes,
 * plus the default basemap of each theme for the things drawn on the map. A
 * visitor can pick either basemap in either theme, so both pairings count.
 * Pure black stands in for any other dark map a host adds.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const representativeBackdrops = {
  white: "#ffffff",
  black: "#000000",
  /** Close to a light OpenStreetMap or Positron land colour. */
  lightMap: "#f2efe9",
  /**
   * The land (background layer) colour of OpenFreeMap Bright, the default
   * basemap in the light theme. It must equal `DEFAULT_BASEMAP_BACKGROUND` in
   * `@mapcairn/core`, which this package cannot import; a test in
   * `packages/web` checks that they agree.
   */
  defaultBasemap: "#f8f4f0",
  /**
   * The land colour of OpenFreeMap Fiord, the default basemap in the dark
   * theme, a mid-dark blue-grey that is neither extreme. It must equal
   * `DEFAULT_DARK_BASEMAP_BACKGROUND` in `@mapcairn/core`; the same test in
   * `packages/web` checks it.
   */
  defaultDarkBasemap: "#45516e",
} as const;

/**
 * The semantic colour roles. Components use these and never a ramp step.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export interface ColourRoles {
  /** Floating chrome (search pill, control groups, sheet). Translucent by default. */
  surface: string;
  /** A surface raised inside another surface (inputs, cards). */
  surfaceRaised: string;
  /** Body text and icons. */
  text: string;
  /** Secondary text. Never used below 13px and never as the only cue. */
  textMuted: string;
  /** The accent: links, selected state, switch-on, selected basemap outline. */
  accent: string;
  /** Opaque tint behind selected rows and chips. */
  accentTint: string;
  /** Text and icons placed on `accent` or on `accentFill`. */
  accentContrast: string;
  /** Dividers inside lists and between grouped controls. Decorative. */
  hairline: string;
  /** The edge of an input, switch track or slider track, where the edge identifies the control. */
  controlBoundary: string;
  /** Border for floating chrome. Transparent in the light theme, where the shadow carries the edge, so forced colours can paint it; a pale ring in the dark theme, where the shadow is lost against a dark map. */
  chromeBorder: string;
  /** Error text and icons. */
  danger: string;
  /** Opaque tint behind an error message. */
  dangerTint: string;
  /** Veil behind a modal sheet. */
  scrim: string;
  /** Outer tone of the two-tone focus ring. */
  focusRing: string;
  /** Inner tone of the focus ring, in the surface colour. */
  focusRingInner: string;
  /**
   * Full pages that are not the map (privacy, errors, the style guide) and
   * the document behind everything. Follows the theme.
   */
  pageBackground: string;
  /**
   * Colour of the map region before the map draws: the land colour of the
   * default basemap of the theme (Bright's in light, Fiord's in dark), so the
   * first view does not flash a different colour before the basemap appears.
   */
  mapBackground: string;
  /**
   * The space around the sphere when the map is drawn as a globe, in place
   * of `mapBackground`. Darker than every pale basemap's land, so the edge
   * of the globe shows, and in the dark theme lighter and bluer than the
   * near-black Dark basemap, so its edge shows too, while still clearing 1.2:1
   * against Fiord's land. A flat map never uses it.
   */
  mapGlobeSpace: string;
  /**
   * Dropped pin, and the arc of the tile-loading indicator. Dark in the light
   * theme, because its white halo shows almost nothing over pale water.
   */
  mapPin: string;
  /**
   * The measure ink, on `mapHalo`: amber (hue 55 to 75), dark in the light
   * theme and light in the dark theme, written as hex so it is inside the sRGB
   * gamut. It draws the crosshair that marks where the next point or stop
   * goes. A measure label puts `mapHalo` text on it.
   */
  mapMeasureLine: string;
  /** A measured area's fill, in the measure ink. Translucent by design. */
  mapMeasureFill: string;
  /** Location accuracy circle outline, in the pin's colour. */
  mapAccuracy: string;
  /** Location accuracy circle fill. Translucent by design. */
  mapAccuracyFill: string;
  /** Outline that separates a pin or line from the map beneath. */
  mapHalo: string;
  /**
   * The background of a filled control (a checked switch, a primary button).
   * The same as `accent` in light; a stronger blue than the pale `accent` in
   * dark. It is not a role a host sets: `createThemeStylesheet` and
   * `resolveAccent` write it from a host's colours, as the host's `accent` in
   * light and, in dark, the SDK's step in the accent's hue, moved in lightness
   * until it holds WCAG 2.2 AA.
   *
   * @beta Added in 0.5.0.
   */
  accentFill: string;
  /**
   * The background of a selected list row. The same as `accentTint` in light;
   * in dark, further off the surface, with text on it at 4.5:1. Written from a
   * host's colours as `accentFill` is: the host's `accentTint` in light, and
   * in dark the SDK's step in the accent's hue.
   *
   * @beta Added in 0.5.0.
   */
  selectedRow: string;
  /**
   * A drawn shape's line, point and vertex edge, on `mapHalo`: magenta (hue
   * 345), dark in light and light in dark, so it clears 3:1 over pale water
   * and parks where a white halo shows nothing.
   *
   * @beta Added in 0.5.0.
   */
  mapDrawLine: string;
  /**
   * A drawn area's fill. Translucent by design.
   *
   * @beta Added in 0.5.0.
   */
  mapDrawFill: string;
  /**
   * A selected or hovered feature's ring, dashes and badge, on `mapHalo`.
   *
   * @beta Added in 0.5.0.
   */
  mapSelection: string;
  /**
   * A selected or hovered area's tint. Translucent by design.
   *
   * @beta Added in 0.5.0.
   */
  mapSelectionFill: string;
  /**
   * A route's line, on `mapRouteCasing`. The map engine draws the route, so it
   * takes this value converted with `toHex`.
   *
   * @beta Added in 0.5.0.
   */
  mapRoute: string;
  /**
   * The wider line under a route, and the letter on a route stop. The same
   * colour as `mapHalo` today, but its own role: the engine draws the route
   * from hex, while the tools draw `mapHalo` as SVG, and the stop letter is
   * held to 4.5:1 against `mapRoute` in this role, so the halo can change for
   * the SVG marks without breaking the route or its stops.
   *
   * @beta Added in 0.5.0.
   */
  mapRouteCasing: string;
}

/**
 * Names of the colour roles, in declaration order.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const colourRoleNames = [
  "surface",
  "surfaceRaised",
  "text",
  "textMuted",
  "accent",
  "accentTint",
  "accentContrast",
  "hairline",
  "controlBoundary",
  "chromeBorder",
  "danger",
  "dangerTint",
  "scrim",
  "focusRing",
  "focusRingInner",
  "pageBackground",
  "mapBackground",
  "mapGlobeSpace",
  "mapPin",
  "mapMeasureLine",
  "mapMeasureFill",
  "mapAccuracy",
  "mapAccuracyFill",
  "mapHalo",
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
 * Everything that differs between light and dark.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export interface ThemeValues {
  /** Default colours. Surfaces are translucent and sit behind a backdrop blur. */
  colour: ColourRoles;
  /**
   * The same roles with opaque surfaces. Used where `backdrop-filter` is not
   * supported and under `prefers-reduced-transparency`.
   */
  opaque: ColourRoles;
  /**
   * `prefers-contrast: more`: opaque surfaces, muted text and hairlines raised
   * to at least 4.5:1 and 3:1. Fully merged so tests can treat every set alike.
   */
  contrastMore: ColourRoles;
  /** The two elevation shadows. Dark values are stronger and add a faint top highlight. */
  shadow: { floating: string; sheet: string };
}

/**
 * The light theme's accent and tint. In light one blue serves text, filled
 * controls and the selected row, so `accentFill` and `selectedRow` are these
 * same values.
 */
const lightAccent = accent[700];
const lightAccentTint = accent[100];

const lightColour: ColourRoles = {
  surface: "oklch(1 0 0 / 0.92)",
  surfaceRaised: "oklch(1 0 0 / 0.94)",
  text: neutral[900],
  textMuted: neutral[700],
  accent: lightAccent,
  accentTint: lightAccentTint,
  accentContrast: "oklch(1 0 0)",
  accentFill: lightAccent,
  selectedRow: lightAccentTint,
  hairline: "oklch(0.22 0.01 250 / 0.12)",
  controlBoundary: neutral[600],
  chromeBorder: "transparent",
  danger: red.textLight,
  dangerTint: red.tintLight,
  scrim: "oklch(0 0 0 / 0.4)",
  focusRing: accent[600],
  focusRingInner: "oklch(1 0 0)",
  pageBackground: "oklch(0.95 0.008 85)",
  mapBackground: representativeBackdrops.defaultBasemap,
  mapGlobeSpace: "oklch(0.82 0.02 250)",
  mapPin: accent[700],
  mapMeasureLine: "#964d09",
  mapMeasureFill: "oklch(0.5 0.12 55 / 0.16)",
  mapAccuracy: accent[700],
  mapAccuracyFill: "oklch(0.55 0.175 255 / 0.12)",
  mapHalo: "oklch(1 0 0)",
  mapDrawLine: "oklch(0.5 0.2 345)",
  mapDrawFill: "oklch(0.5 0.2 345 / 0.16)",
  mapSelection: accent[700],
  mapSelectionFill: "oklch(0.46 0.15 255 / 0.16)",
  mapRoute: accent[700],
  mapRouteCasing: "oklch(1 0 0)",
};

const darkColour: ColourRoles = {
  surface: "oklch(0.19 0.008 250 / 0.92)",
  surfaceRaised: "oklch(0.25 0.009 250 / 0.88)",
  text: neutral[50],
  textMuted: neutral[300],
  accent: accent[300],
  accentTint: "oklch(0.3 0.06 255)",
  accentContrast: neutral[950],
  accentFill: accent[500],
  selectedRow: accent[900],
  hairline: "oklch(1 0 0 / 0.14)",
  controlBoundary: "oklch(0.7 0.01 250)",
  chromeBorder: "oklch(1 0 0 / 0.36)",
  danger: red.textDark,
  dangerTint: red.tintDark,
  scrim: "oklch(0 0 0 / 0.6)",
  focusRing: accent[400],
  focusRingInner: "oklch(0.19 0.008 250)",
  pageBackground: "oklch(0.24 0.008 250)",
  mapBackground: representativeBackdrops.defaultDarkBasemap,
  mapGlobeSpace: "oklch(0.31 0.025 255)",
  mapPin: accent[400],
  mapMeasureLine: "#f5b75b",
  mapMeasureFill: "oklch(0.82 0.13 75 / 0.24)",
  mapAccuracy: accent[400],
  mapAccuracyFill: "oklch(0.55 0.175 255 / 0.2)",
  mapHalo: "oklch(0.19 0.008 250)",
  mapDrawLine: "oklch(0.78 0.14 345)",
  mapDrawFill: "oklch(0.78 0.14 345 / 0.24)",
  mapSelection: accent[400],
  mapSelectionFill: "oklch(0.74 0.125 255 / 0.24)",
  mapRoute: accent[400],
  mapRouteCasing: "oklch(0.19 0.008 250)",
};

/**
 * Light and dark values for every themed token.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const themeValues: Record<ThemeName, ThemeValues> = {
  light: {
    colour: lightColour,
    opaque: {
      ...lightColour,
      surface: "oklch(0.995 0.002 250)",
      surfaceRaised: "oklch(1 0 0)",
    },
    contrastMore: {
      ...lightColour,
      surface: "oklch(1 0 0)",
      surfaceRaised: "oklch(1 0 0)",
      text: "oklch(0.15 0.01 250)",
      textMuted: neutral[800],
      hairline: neutral[600],
      controlBoundary: neutral[700],
      chromeBorder: neutral[700],
    },
    shadow: {
      floating:
        "0 1px 2px oklch(0.2 0.02 250 / 0.12), 0 4px 16px oklch(0.2 0.02 250 / 0.14)",
      sheet:
        "0 0 2px oklch(0.2 0.02 250 / 0.1), 0 -4px 24px oklch(0.2 0.02 250 / 0.16), 0 8px 32px oklch(0.2 0.02 250 / 0.12)",
    },
  },
  dark: {
    colour: darkColour,
    opaque: {
      ...darkColour,
      surface: "oklch(0.2 0.008 250)",
      surfaceRaised: "oklch(0.26 0.009 250)",
    },
    contrastMore: {
      ...darkColour,
      surface: "oklch(0.17 0.008 250)",
      surfaceRaised: "oklch(0.17 0.008 250)",
      text: "oklch(1 0 0)",
      textMuted: neutral[100],
      hairline: neutral[400],
      controlBoundary: neutral[300],
      chromeBorder: neutral[300],
      focusRingInner: "oklch(0.17 0.008 250)",
    },
    shadow: {
      floating:
        "0 1px 2px oklch(0 0 0 / 0.4), 0 4px 16px oklch(0 0 0 / 0.45), inset 0 1px 0 oklch(1 0 0 / 0.07)",
      sheet:
        "0 0 2px oklch(0 0 0 / 0.4), 0 -4px 24px oklch(0 0 0 / 0.5), 0 8px 32px oklch(0 0 0 / 0.4), inset 0 1px 0 oklch(1 0 0 / 0.07)",
    },
  },
};

/**
 * Colours for `forced-colors: active`, written as CSS system colours. Only the
 * chrome roles are mapped; map overlay colours stay as they are because the
 * map is drawn on a canvas that forced colours does not recolour.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const forcedColors: Partial<ColourRoles> = {
  surface: "Canvas",
  surfaceRaised: "Canvas",
  text: "CanvasText",
  textMuted: "CanvasText",
  accent: "Highlight",
  accentTint: "Canvas",
  accentContrast: "HighlightText",
  accentFill: "Highlight",
  selectedRow: "Canvas",
  hairline: "CanvasText",
  controlBoundary: "ButtonBorder",
  chromeBorder: "CanvasText",
  danger: "CanvasText",
  dangerTint: "Canvas",
  focusRing: "Highlight",
  focusRingInner: "Canvas",
  pageBackground: "Canvas",
  mapBackground: "Canvas",
  mapGlobeSpace: "Canvas",
};

/**
 * Opaque colours for the `theme-color` meta tag: the default surface
 * flattened over each theme's page background, so the browser chrome keeps
 * the theme's own lightness above the map and on every other page.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const themeColor: Record<ThemeName, string> = {
  light: toHex(
    compositeOver(
      themeValues.light.colour.surface,
      themeValues.light.colour.pageBackground,
    ),
  ),
  dark: toHex(
    compositeOver(
      themeValues.dark.colour.surface,
      themeValues.dark.colour.pageBackground,
    ),
  ),
};

/**
 * Backdrop blur applied behind translucent surfaces.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const blurValue = "blur(20px) saturate(150%)";

/**
 * Spacing scale in pixels, plus the screen inset.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const space = {
  xxs: "4px",
  xs: "8px",
  sm: "12px",
  md: "16px",
  lg: "24px",
  xl: "32px",
} as const;

/**
 * Distance from the screen edge to floating chrome.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const inset = "12px";

/**
 * Corner radii by role.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const radius = {
  pill: "24px",
  sheet: "20px",
  control: "14px",
  inner: "10px",
  round: "50%",
} as const;

/**
 * Type scale. Sizes are in rem so they follow the user's font size; line
 * height is unitless and tracking is in em. Only weights 400 and 600 exist.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const typeScale = {
  small: { size: "0.8125rem", lineHeight: "1.4", tracking: "0.01em" },
  body: { size: "0.9375rem", lineHeight: "1.45", tracking: "0em" },
  large: { size: "1.0625rem", lineHeight: "1.4", tracking: "-0.005em" },
  title: { size: "1.375rem", lineHeight: "1.25", tracking: "-0.015em" },
  /**
   * The one display size, for the heading of a full page that is not the map
   * (the reference host's product page). The map's chrome never uses it.
   */
  display: { size: "2.5rem", lineHeight: "1.1", tracking: "-0.025em" },
} as const;

/**
 * Tracking and line height for text in a script that tracking or a tight line
 * breaks. Letter spacing, positive or negative, cuts the joins of Arabic
 * script and the conjuncts of the Indic scripts, and the tall marks of Indic,
 * Thai and Khmer text collide at the Latin line heights. Tracking is zero and
 * every step gets a line height of 1.5 or more. A host may set these tokens;
 * Latin text never reads them.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const nonLatinType = {
  tracking: "0em",
  lineHeight: {
    small: "1.6",
    body: "1.6",
    large: "1.6",
    title: "1.5",
    display: "1.5",
  },
} as const;

/**
 * The language subtags that take {@link nonLatinType}, matched with `:lang()`
 * so a region or script subtag (`zh-Hans`) matches too. The list is not
 * exhaustive; a host adds rules for others. Custom properties inherit, so a
 * Latin span inside a listed language keeps these values.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const nonLatinLanguages = [
  "ar",
  "fa",
  "ur",
  "ps",
  "sd",
  "ug",
  "ckb",
  "ku",
  "yi",
  "ji",
  "dv",
  "syr",
  "he",
  "iw",
  "hi",
  "mr",
  "ne",
  "bn",
  "as",
  "sa",
  "gu",
  "pa",
  "or",
  "ta",
  "te",
  "kn",
  "ml",
  "si",
  "th",
  "lo",
  "km",
  "my",
  "am",
  "ti",
  "bo",
  "dz",
  "mn",
  "jv",
  "ks",
  "ka",
  "hy",
  "ja",
  "ko",
  "zh",
  "yue",
  "cmn",
] as const;

/**
 * Font weights. Nothing else is declared in `@font-face`.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const fontWeight = { regular: "400", semibold: "600" } as const;

/**
 * The font stack: the self-hosted variable face, its metric-matched fallback
 * (declared in `tokens.css`, from `tokens.css.ts`) and then system fonts that
 * also cover non-Latin place names.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const fontFamily =
  '"IBM Plex Sans Variable", "IBM Plex Sans Fallback", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/**
 * The stack for code samples only: the system's own monospaced faces, so no
 * second web font is downloaded. Interface text never uses it.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const fontFamilyMono =
  'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';

/**
 * Interactive sizes and the icon system.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const size = {
  control: "3rem",
  minTarget: "2.75rem",
  gapBetweenTargets: "0.5rem",
  icon: "24px",
} as const;

/**
 * Focus ring widths. `prefers-contrast: more` raises both.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const focusWidth = { inner: "2px", outer: "2px" } as const;

/**
 * Focus ring widths under `prefers-contrast: more`.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const focusWidthContrastMore = { inner: "3px", outer: "3px" } as const;

/**
 * A critically damped-ish spring (damping ratio 0.72) sampled to `linear()`,
 * peaking about 3.5% over. Used for the sheet only.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const spring =
  "linear(0, 0.229, 0.593, 0.858, 0.992, 1.035, 1.035, 1.021, 1.009, 1.002, 0.999, 0.999, 0.999, 0.999, 1, 1, 1, 1, 1)";

/**
 * Motion tokens. Only transform and opacity animate.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const motion = {
  duration: { fast: "120ms", base: "200ms", slow: "320ms" },
  /** Durations when `prefers-reduced-motion: reduce` is set. */
  durationReduced: "0.01ms",
  easing: "cubic-bezier(0.2, 0, 0, 1)",
  spring,
} as const;

/**
 * Z layers from bottom to top, with room between for local adjustments.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const zIndex = {
  map: "0",
  mapOverlay: "10",
  chrome: "20",
  chromeRaised: "30",
  sheet: "40",
  toolbar: "50",
  popover: "60",
  toast: "70",
} as const satisfies Record<ZLayerName, string>;

/**
 * Z layer names in stacking order, bottom to top.
 * @beta Part of the `tokenValues` namespace, whose names and shapes may change.
 */
export const zLayerOrder = [
  "map",
  "mapOverlay",
  "chrome",
  "chromeRaised",
  "sheet",
  "toolbar",
  "popover",
  "toast",
] as const satisfies readonly ZLayerName[];
