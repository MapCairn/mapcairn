// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
export {
  type AccentFailure,
  type AccentPair,
  type AccentResolution,
  type AccentRole,
  type DerivedRole,
  type DerivedSource,
  type FillColours,
  type ResolveAccentOptions,
  resolveAccent,
} from "./accent";
export {
  type ContrastFinding,
  checkThemeContrast,
  type ThemeContrastCheck,
  type ThemeOverride,
  type ThemeShape,
} from "./checkThemeContrast";
export type {
  InvalidColour,
  InvalidColourReason,
  ThemeColours,
} from "./colourReason";
export {
  type ColourInput,
  compositeOver,
  contrastRatio,
  parseColour,
  type Rgba,
  toHex,
} from "./contrast";
export type {
  BackdropName,
  ContrastBackground,
  PairKind,
  ThemeColourRole,
} from "./contrastPairs";
export {
  createThemeStylesheet,
  type ThemeStylesheet,
  type ThemeStylesheetCreated,
  type ThemeStylesheetOptions,
  type ThemeStylesheetRefused,
} from "./createThemeStylesheet";
export { mapOverlayTokens } from "./mapOverlayTokens";
export type { ThemeName, ZLayerName } from "./names";
export {
  blur,
  focusRingStyle,
  surfaceBlurStyle,
  surfaceBlurSupported,
  tokens,
} from "./tokens.css";
/**
 * Every design-token value as plain typed data: the oklch colours, spacing,
 * sizes and type scale that `tokens` turns into CSS custom properties. Read it
 * where the value itself is needed, such as in a contrast calculation.
 * @beta The names and shapes of the values behind the token contract are the
 *   SDK's to change; a host reads `tokens` and the colour roles, and `ThemeName`
 *   and `ZLayerName` are exported on their own.
 */
export * as tokenValues from "./tokenValues";
export { zLayer } from "./zLayer";
