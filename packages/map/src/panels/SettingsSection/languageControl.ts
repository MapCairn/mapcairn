// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type LanguageOption,
  languageDirection,
  type MessageCatalogue,
  message,
} from "@mapcairn/core";
import type { Announce } from "../../ui/LiveRegion";

/** The value of the "follow the browser" choice, which no language tag can equal. */
export const AUTOMATIC = "auto";

/** One choice of the Language control. */
export interface LanguageItem {
  readonly value: string;
  readonly label: string;
  /** The language the label is written in, so it is read in that language. */
  readonly lang?: string;
  /** The reading direction of that language, so a right-to-left name sits right. */
  readonly dir?: "ltr" | "rtl";
}

/**
 * Automatic, which names the language it resolves to, then each language the
 * host offers in the host's order, named in its own language. A tag the host
 * does not offer is never shown: Automatic then names the Language field's own
 * label instead.
 * @param automatic - The tag Automatic resolves to.
 */
export function languageItems(
  t: MessageCatalogue["t"],
  offered: readonly LanguageOption[],
  automatic: string,
): readonly LanguageItem[] {
  const resolved = offered.find(({ tag }) => tag === automatic)?.label;
  return [
    {
      value: AUTOMATIC,
      label: t("settings.language.autoNamed", {
        language: resolved ?? t("settings.language.label", {}),
      }),
    },
    ...offered.map(({ tag, label }) => ({
      value: tag,
      label,
      lang: tag,
      dir: languageDirection(tag, offered),
    })),
  ];
}

/** The label of a language the host offers, or undefined for none (null) or a tag it does not offer. */
export function languageLabel(
  offered: readonly LanguageOption[],
  language: string | null,
): string | undefined {
  return offered.find(({ tag }) => tag === language)?.label;
}

/** What {@link selectedLanguage} reads. */
export interface LanguageSelectionState {
  /** The languages the host offers. */
  readonly offered: readonly LanguageOption[];
  /** The stored choice: a tag, or null for Automatic. */
  readonly stored: string | null;
  /** The language the interface is in. */
  readonly shown: string;
  /** The language whose messages failed to load, if any. */
  readonly failed: string | null;
}

/**
 * The value the control shows as selected. A stored language the host does not
 * offer reads as Automatic. While the stored language is the one that failed,
 * the control shows the language the interface is in instead, because that is
 * what the person is looking at.
 */
export function selectedLanguage({
  offered,
  stored,
  shown,
  failed,
}: LanguageSelectionState): string {
  const isOffered = (tag: string | null) =>
    offered.some((option) => option.tag === tag);
  const chosen = isOffered(stored) ? stored : null;
  const onScreen = isOffered(shown) ? shown : null;
  return (
    (failed !== null && chosen === failed ? onScreen : chosen) ?? AUTOMATIC
  );
}

/** What picking an item does. */
export type LanguageChoice =
  | { readonly action: "retry" }
  | { readonly action: "store"; readonly language: string | null };

/**
 * Picking the language that failed, when it is the stored one, asks for it
 * again; anything else is stored, with null for Automatic.
 */
export function languageChoice(
  next: string,
  state: { readonly failed: string | null; readonly stored: string | null },
): LanguageChoice {
  if (next === state.failed && state.stored === next) {
    return { action: "retry" };
  }
  return { action: "store", language: next === AUTOMATIC ? null : next };
}

/**
 * Announces, politely and kept, that a language could not be loaded. It says
 * nothing when none failed. The visible status is plain text, so nothing is
 * read twice.
 */
export function announceLanguageFailure(
  announce: Announce,
  failedLabel: string | undefined,
): void {
  if (failedLabel === undefined) {
    return;
  }
  announce(message("settings.language.loadFailed", { language: failedLabel }), {
    keep: true,
  });
}

/**
 * Announces, politely and not kept, the language now shown. Arrowing past
 * several languages on a closed select speaks only the last.
 */
export function announceLanguageChange(
  announce: Announce,
  label: string,
): void {
  announce(message("settings.language.changed", { language: label }));
}
