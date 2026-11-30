// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LanguageOption, MessageCatalogue } from "@mapcairn/core";
import { isSitePath, isWebAddress } from "../../ui/linkAddress";
import { languageItems } from "./languageControl";

/** One choice of a segmented field. */
export interface ChoiceItem {
  readonly value: string;
  readonly label: string;
  /** The language the label is written in, when it differs from the page's. */
  readonly lang?: string;
}

/** A labelled single-choice field. */
export interface ChoiceField {
  readonly label: string;
  readonly options: readonly ChoiceItem[];
}

/** The Language field: its choices and the words of its failure status. */
export interface LanguageField extends ChoiceField {
  /** The label of the button that asks for the failed language again. */
  readonly tryAgain: string;
}

/** The Privacy subsection. */
export interface PrivacyContent {
  readonly heading: string;
  /** The host's statement, or null to say nothing under the heading. */
  readonly statement: string | null;
  /** The link to the policy, only for an address a link may take. */
  readonly link: { readonly href: string; readonly label: string } | undefined;
}

/** What Settings says, in the active language. */
export interface SettingsContent {
  readonly title: string;
  readonly theme: ChoiceField;
  readonly units: ChoiceField;
  readonly mapShape: ChoiceField;
  /** Present only when the host offers more than one language. */
  readonly language: LanguageField | undefined;
  readonly zoomButtons: {
    readonly label: string;
    readonly description: string;
  };
  /** Said when changes will not be remembered; absent when they will. */
  readonly notSaved: string | undefined;
  /** Absent with neither a statement nor a link. */
  readonly privacy: PrivacyContent | undefined;
}

/** What decides what Settings has. */
export interface SettingsContentOptions {
  /** The languages the host offers. */
  readonly offered: readonly LanguageOption[];
  /** Whether settings are remembered on this device. */
  readonly persistent: boolean;
  /**
   * Where the privacy policy is: a path on the host's site or an `http` or
   * `https` address. Any other address, and an empty one, draws no link.
   */
  readonly privacyHref: string;
  /**
   * The host's privacy statement. `undefined` is the catalogue's default,
   * which names no provider; `null` or an empty text says nothing.
   */
  readonly privacyNote: string | null | undefined;
}

/** The address when it is one a link may take, else an empty text. */
function acceptedAddress(href: string): string {
  return isSitePath(href) || isWebAddress(href) ? href : "";
}

function privacyContent(
  t: MessageCatalogue["t"],
  { privacyHref, privacyNote }: SettingsContentOptions,
): PrivacyContent | undefined {
  const href = acceptedAddress(privacyHref);
  const given =
    privacyNote === undefined ? t("settings.privacy.default", {}) : privacyNote;
  const statement = given === "" ? null : given;
  if (statement === null && !href) {
    return undefined;
  }
  return {
    heading: t("settings.privacy.heading", {}),
    statement,
    link: href ? { href, label: t("settings.privacy.link", {}) } : undefined,
  };
}

/**
 * What Settings says: the section's words, the choices of each field, and which
 * parts it has (the Language field for a host with more than one language, the
 * not-saved note when storage is blocked, the Privacy subsection when it has a
 * statement or a link), every word looked up by key in the catalogue.
 */
export function settingsContent(
  { t }: MessageCatalogue,
  options: SettingsContentOptions,
): SettingsContent {
  return {
    title: t("settings.title", {}),
    theme: {
      label: t("settings.theme.label", {}),
      options: [
        { value: "system", label: t("settings.theme.system", {}) },
        { value: "light", label: t("settings.theme.light", {}) },
        { value: "dark", label: t("settings.theme.dark", {}) },
      ],
    },
    units: {
      label: t("settings.units.label", {}),
      options: [
        { value: "metric", label: t("settings.units.metric", {}) },
        { value: "imperial", label: t("settings.units.imperial", {}) },
      ],
    },
    mapShape: {
      label: t("settings.mapShape.label", {}),
      options: [
        { value: "flat", label: t("settings.mapShape.flat", {}) },
        { value: "globe", label: t("settings.mapShape.globe", {}) },
      ],
    },
    language:
      options.offered.length > 1
        ? {
            label: t("settings.language.label", {}),
            options: languageItems(t, options.offered),
            tryAgain: t("settings.language.tryAgain", {}),
          }
        : undefined,
    zoomButtons: {
      label: t("settings.zoomButtons.label", {}),
      description: t("settings.zoomButtons.description", {}),
    },
    notSaved: options.persistent ? undefined : t("settings.notSaved", {}),
    privacy: privacyContent(t, options),
  };
}
