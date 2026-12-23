// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { isInSrgbGamut, parseColor } from "./contrast";
import { opaqueRoles, type ThemeColorRole } from "./contrastPairs";
import type { ThemeName } from "./names";

/**
 * The interface color roles a host may override. Page and map roles, the
 * overlay roles and the data palette are not here: they carry their own
 * guarantees or belong to the host.
 */
export type ThemeColors = Record<ThemeColorRole, string>;

/**
 * Why a proposed color could not be checked. `unparseable` means it is not a
 * string, or not hex, `rgb()`/`rgba()` or `oklch()`: the only syntaxes read.
 * More reasons may be added in a minor release, so a reader treats one it
 * does not know as a color that could not be checked.
 */
export type InvalidColorReason =
  | "unknown-role"
  | "unparseable"
  | "out-of-gamut"
  | "translucent"
  | "unknown-key"
  | "malformed"
  | "unreadable";

/** A proposed color that was not checked, so its pairs are missing from the findings. */
export interface InvalidColor {
  /** The theme it was proposed for, or `null` when it concerns the whole override. */
  theme: ThemeName | null;
  /**
   * The role, or the key or section that could not be used: `override` for
   * an override that is not a plain object, `color` for a section that is not
   * (with `theme` set when it is one theme's section), `accent` for the
   * shorthand.
   */
  role: string;
  /** The value as the host supplied it. */
  value: unknown;
  /** Why it could not be checked. */
  reason: InvalidColorReason;
}

const overridable: Record<ThemeColorRole, true> = {
  surface: true,
  surfaceRaised: true,
  text: true,
  textMuted: true,
  accent: true,
  accentTint: true,
  accentContrast: true,
  hairline: true,
  controlBoundary: true,
  danger: true,
  dangerTint: true,
  scrim: true,
  focusRing: true,
  focusRingInner: true,
};

/** Whether a host may override this role. */
export function isRole(role: string): role is ThemeColorRole {
  return Object.hasOwn(overridable, role);
}

/** Why a color proposed for a role cannot be checked, or `null` when it can. */
export function invalidReason(
  role: ThemeColorRole,
  value: unknown,
): InvalidColorReason | null {
  if (typeof value !== "string") {
    return "unparseable";
  }
  try {
    const color = parseColor(value);
    if (!isInSrgbGamut(value)) {
      return "out-of-gamut";
    }
    return opaqueRoles.has(role) && color.a < 1 ? "translucent" : null;
  } catch {
    return "unparseable";
  }
}
