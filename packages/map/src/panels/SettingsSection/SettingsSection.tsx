// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { announceProjection, type LanguageOption } from "@mapcairn/core";
import {
  type Ref,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import { useReadingDirection } from "../../hooks/useReadingDirection";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import {
  useLanguageLoad,
  useLanguages,
  useMessages,
  usePreferences,
  useSettings,
  useTheme,
} from "../../services";
import { useAnnounce } from "../../ui/LiveRegion";
import type { HeadingLevel } from "../Section";
import {
  announceLanguageFailure,
  failedLanguageLabel,
  languageChoice,
  selectedLanguage,
} from "./languageControl";
import { host } from "./SettingsSection.css";
import type { SettingsSectionElement } from "./SettingsSectionElement";
import { settingsContent } from "./settingsContent";

/** The languages of a host that offers none, one object so a render does not make a new one. */
const NO_LANGUAGES: readonly LanguageOption[] = [];

/** Props for {@link SettingsSection}. */
export interface SettingsSectionProps {
  /** The heading level. Defaults to 3, below the sheet's h2 title. */
  readonly headingLevel?: HeadingLevel;
  /**
   * Where the privacy policy is: a path on the host's site (`/privacy`) or an
   * `http` or `https` address, and no link is drawn for any other address.
   * Defaults to `/privacy`. An empty string draws
   * no link, for a host that has no such page. With no link and no statement
   * (`privacyNote` of `null` or an empty string) the Privacy subsection is
   * left out.
   */
  readonly privacyHref?: string;
  /**
   * The host's privacy statement, shown under the Privacy heading. Defaults to
   * the catalogue's `settings.privacy.default`, which names no provider because
   * the SDK does not know which services a host uses. A host names its own
   * providers here and says what it sends to each. `null` or an empty string
   * shows no statement. Plain text.
   */
  readonly privacyNote?: string | null;
  /** Receives the heading, so the sheet can focus it. */
  readonly headingRef?: Ref<HTMLHeadingElement>;
}

/**
 * The settings: theme, units, map shape (flat or globe), language (only when
 * the host offers more than one) and zoom buttons, a note when changes will
 * not be remembered, and a short privacy statement (the host's, or the
 * catalogue's `settings.privacy.default`) with a link to the policy.
 * @remarks The zoom switch shows the stored choice, or the device default
 *   (on with a mouse, off on touch) while nothing is stored. Toggling it stores
 *   an explicit boolean, so a person who turns it on keeps it on everywhere.
 *   While the messages for the chosen language have failed to load the Language
 *   control shows the language the interface is in as selected, with a status
 *   and Try again, and choosing the failed language again retries it. The
 *   failure is announced once, politely, when it first appears.
 *
 *   The section is drawn by a private element (`SettingsSectionElement`); this
 *   part reads the services, announces, and hands the element its words and
 *   what is chosen.
 */
export function SettingsSection({
  headingLevel = 3,
  privacyHref = "/privacy",
  privacyNote,
  headingRef,
}: SettingsSectionProps) {
  const { choice, setChoice } = useTheme();
  const { settings, update, persistent } = useSettings();
  const { finePointer } = usePreferences();
  const announce = useAnnounce();
  const messages = useMessages();
  const offered = useLanguages()?.languages ?? NO_LANGUAGES;
  const languageLoad = useLanguageLoad();
  const direction = useReadingDirection();
  const headingId = useId();
  const elements = useLoadedPrivateElements();
  const element = useRef<SettingsSectionElement>(null);
  const failed = languageLoad?.failed ?? null;
  const retrying = languageLoad?.retrying ?? false;
  const failedLabel = failedLanguageLabel(offered, failed);
  // The heading is inside the element, drawn by the time this effect runs. It
  // is handed over again only when it can be a different node: the elements
  // arriving, or a new level, which draws a new tag.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the elements arriving and the level are the triggers; the heading is read from the element as it is then.
  useImperativeHandle(
    headingRef,
    () => element.current?.heading ?? (null as unknown as HTMLHeadingElement),
    [elements.status, headingLevel],
  );
  // A new object would draw the section again on every commit, so the words
  // and the failure are rebuilt only when what they are made of changes.
  const content = useMemo(
    () =>
      settingsContent(messages, {
        offered,
        persistent,
        privacyHref,
        privacyNote,
      }),
    [messages, offered, persistent, privacyHref, privacyNote],
  );
  const languageFailure = useMemo(
    () =>
      failedLabel === undefined
        ? undefined
        : {
            text: messages.t("settings.language.loadFailed", {
              language: failedLabel,
            }),
            retrying,
          },
    [messages, failedLabel, retrying],
  );

  useEffect(() => {
    announceLanguageFailure(announce, failedLabel);
  }, [announce, failedLabel]);

  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<SettingsSectionElement>
      tag={elements.value.settings}
      className={host}
      elementRef={element}
      configure={(section) => {
        section.headingId = headingId;
        section.headingLevel = headingLevel;
        section.content = content;
        section.direction = direction;
        section.theme = choice;
        section.units = settings.units;
        section.projection = settings.projection;
        section.zoomButtons = settings.zoomButtons ?? finePointer;
        section.selectedLanguage = selectedLanguage({
          offered,
          stored: settings.language,
          shown: messages.language,
          failed,
        });
        section.languageFailure = languageFailure;
        section.setTheme = setChoice;
        section.setUnits = (units) => update({ units });
        section.setProjection = (projection) => {
          update({ projection });
          announce(announceProjection(projection));
        };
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
      }}
    />
  );
}
