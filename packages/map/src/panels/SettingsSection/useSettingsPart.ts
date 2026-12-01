// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LanguageOption } from "@mapcairn/core";
import { useReadingDirection } from "../../hooks/useReadingDirection";
import {
  useLanguageLoad,
  useLanguages,
  usePreferences,
  useSettings,
  useTheme,
} from "../../services";
import type { SettingsInputs } from "./settingsBinding";

/** The languages of a host that offers none, one object so a render does not make a new one. */
const NO_LANGUAGES: readonly LanguageOption[] = [];

/** What Settings is told from outside the sheet's content. */
export interface SettingsPartProps
  extends Partial<Pick<SettingsInputs, "privacyHref">>,
    Pick<SettingsInputs, "privacyNote"> {}

/** What the Settings section is drawn from. */
export function useSettingsPart({
  privacyHref = "/privacy",
  privacyNote,
}: SettingsPartProps): SettingsInputs {
  const { choice, setChoice } = useTheme();
  const { settings, update, persistent } = useSettings();
  const { finePointer } = usePreferences();
  const offered = useLanguages()?.languages ?? NO_LANGUAGES;
  const languageLoad = useLanguageLoad();
  const direction = useReadingDirection();
  return {
    theme: choice,
    setTheme: setChoice,
    settings,
    update,
    persistent,
    finePointer,
    offered,
    languageLoad,
    direction,
    privacyHref,
    privacyNote,
  };
}
