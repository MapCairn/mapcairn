// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  LanguageOption,
  ReadingDirection,
  Settings,
  ThemeChoice,
} from "@mapcairn/core";
import { memoLast } from "../../lit/memoLast";
import type { Announce } from "../../ui/LiveRegion";
import type { PartBinding } from "../SheetContent/partBinding";
import {
  announceLanguageChange,
  announceLanguageFailure,
  languageChoice,
  languageLabel,
  selectedLanguage,
} from "./languageControl";
import type {
  LanguageFailure,
  SettingsSectionElement,
} from "./SettingsSectionElement";
import { type SettingsContent, settingsContent } from "./settingsContent";

/** Where the load of a chosen language stands, for a host that offers languages. */
export interface LanguageLoadState {
  /** The tag of the language whose messages failed to load, or null. */
  readonly failed: string | null;
  /** Whether a retry is under way. */
  readonly retrying: boolean;
  /** Loads the failed language again. */
  readonly retry: () => void;
}

/** What the Settings section is drawn from. */
export interface SettingsInputs {
  /** The chosen theme. */
  readonly theme: ThemeChoice;
  /** Stores the theme a person picked. */
  readonly setTheme: (theme: ThemeChoice) => void;
  /** The stored settings. */
  readonly settings: Settings;
  /** Merges a patch into the stored settings. */
  readonly update: (patch: Partial<Settings>) => void;
  /** False when storage is blocked, so changes will not be remembered. */
  readonly persistent: boolean;
  /** Whether the primary pointer is fine, which turns the zoom buttons on while nothing is stored. */
  readonly finePointer: boolean;
  /** The languages the host offers; the Language control is there for more than one. */
  readonly offered: readonly LanguageOption[];
  /** The tag Automatic resolves to: the language the page would be in with no choice stored. */
  readonly automatic: string;
  /** The language load, or undefined for a host that offers no languages. */
  readonly languageLoad?: LanguageLoadState;
  /** The page's reading direction, which the controls' arrow keys follow. */
  readonly direction: ReadingDirection;
  /**
   * Where the privacy policy is: a path on the host's site (`/privacy`) or an
   * `http` or `https` address, and no link is drawn for any other address. An
   * empty string draws no link, for a host that has no such page. With no link
   * and no statement the Privacy subsection is left out.
   */
  readonly privacyHref: string;
  /**
   * The host's privacy statement, shown under the Privacy heading. Without one
   * it is the catalogue's `settings.privacy.default`, which names no provider
   * because the SDK does not know which services a host uses. A host names its
   * own providers here and says what it sends to each. `null` or an empty
   * string shows no statement. Plain text.
   */
  readonly privacyNote?: string | null;
}

/**
 * Hands the Settings section its words and what is chosen, stores what a
 * person picks and says what changed. While the messages for the chosen
 * language have failed to load, the Language control shows the language the
 * interface is in as selected, with a status and Try again, and choosing the
 * failed language again retries it. The failure is announced once, politely,
 * when it first appears, and so is each change of the language shown, politely
 * and not kept, so a run of changes speaks only the last.
 */
export function createSettingsBinding(): PartBinding<
  SettingsSectionElement,
  SettingsInputs
> {
  const content = memoLast<SettingsContent>();
  const failure = memoLast<LanguageFailure | undefined>();
  let announced: string | undefined;
  let shown: string | undefined;

  /** Says the language now shown, but not the one the section was first drawn in. */
  function announceChange(
    announce: Announce,
    offered: readonly LanguageOption[],
    language: string,
  ): void {
    const label = languageLabel(offered, language);
    const changed = shown !== undefined && shown !== language;
    shown = language;
    if (changed && label !== undefined) {
      announceLanguageChange(announce, label);
    }
  }

  return {
    draw(section, inputs, { headingId, messages, announce }) {
      const { offered, automatic, persistent, privacyHref, privacyNote } =
        inputs;
      const { settings, update, languageLoad } = inputs;
      const failed = languageLoad?.failed ?? null;
      const retrying = languageLoad?.retrying ?? false;
      const failedLabel = languageLabel(offered, failed);

      section.headingId = headingId;
      section.content = content(
        [messages, offered, automatic, persistent, privacyHref, privacyNote],
        () =>
          settingsContent(messages, {
            offered,
            automatic,
            persistent,
            privacyHref,
            privacyNote,
          }),
      );
      section.direction = inputs.direction;
      section.theme = inputs.theme;
      section.units = settings.units;
      section.zoomButtons = settings.zoomButtons ?? inputs.finePointer;
      section.selectedLanguage = selectedLanguage({
        offered,
        stored: settings.language,
        shown: messages.language,
        failed,
      });
      section.languageFailure = failure(
        [messages, failedLabel, retrying],
        () =>
          failedLabel === undefined
            ? undefined
            : {
                text: messages.t("settings.language.loadFailed", {
                  language: failedLabel,
                }),
                retrying,
              },
      );
      section.setTheme = inputs.setTheme;
      section.setUnits = (units) => update({ units });
      section.setZoomButtons = (zoomButtons) => update({ zoomButtons });
      section.chooseLanguage = (next) => {
        const action = languageChoice(next, {
          failed,
          stored: settings.language,
        });
        if (action.action === "retry") {
          languageLoad?.retry();
          return;
        }
        update({ language: action.language });
      };
      section.retryLanguage = () => languageLoad?.retry();

      announceChange(announce, offered, messages.language);
      if (failedLabel !== announced) {
        announced = failedLabel;
        announceLanguageFailure(announce, failedLabel);
      }
    },
  };
}
