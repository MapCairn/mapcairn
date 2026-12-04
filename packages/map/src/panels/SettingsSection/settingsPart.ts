// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { SettingsInputs } from "./settingsBinding";

/** What Settings is told from outside the sheet's content. */
export interface SettingsPartProps
  extends Partial<Pick<SettingsInputs, "privacyHref">>,
    Pick<SettingsInputs, "privacyNote"> {}

/** What Settings takes from the services: the theme, the settings, the languages and the device. */
export type SettingsPartServices = Omit<
  SettingsInputs,
  "privacyHref" | "privacyNote"
>;

/** What the Settings section is drawn from. */
export function settingsPart(
  { privacyHref = "/privacy", privacyNote }: SettingsPartProps,
  services: SettingsPartServices,
): SettingsInputs {
  return { ...services, privacyHref, privacyNote };
}
