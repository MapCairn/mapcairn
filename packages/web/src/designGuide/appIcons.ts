// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import * as generated from "../icons.generated";
import { phosphorName } from "./litMirroringFaults";

// The host's list is its own, but `iconMirroring.test.ts` also reads the icons `packages/map/src` draws and holds `ICON_MIRRORING` to both, so an icon added in either place needs a decision there.

/** The ending of a generated constant's name. */
const CONSTANT_ENDING = "_ICON";

/** The constants that are the solid weight, which the style guide does not list. */
const SOLID_CONSTANT = /_FILL_ICON$/;

/**
 * Every Phosphor icon the app draws, keyed by its Phosphor name, as the path of
 * its regular weight on a 256 by 256 grid (Phosphor Icons, MIT: see
 * ATTRIBUTIONS.md). They are the regular-weight icons of `icons.generated.ts`,
 * which `npm run icons:write` copies from the Phosphor package. A unit test
 * keeps the list equal to the icons the code uses.
 */
export const APP_ICONS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(generated)
    .filter(([constant]) => !SOLID_CONSTANT.test(constant))
    .map(([constant, icon]) => [
      phosphorName(constant.slice(0, -CONSTANT_ENDING.length)),
      icon.path,
    ]),
);

/**
 * The path of one of the app's icons.
 * @throws When the app uses no icon of that name, so a typo never draws nothing.
 */
export function appIconPath(name: string): string {
  const path = APP_ICONS[name];
  if (path === undefined) {
    throw new Error(`The app has no icon named ${name}.`);
  }
  return path;
}
