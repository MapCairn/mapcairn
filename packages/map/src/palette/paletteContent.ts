// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceSearchResults,
  formatMessage,
  type MessageCatalogue,
  resolveText,
} from "@mapcairn/core";
import type { PaletteShortcut } from "./paletteShortcut";

/** Every fixed word of the command palette, in the language in use. */
export interface PaletteContent {
  /** The dialog's heading, which names it. */
  readonly title: string;
  /** The text field's name. */
  readonly inputLabel: string;
  /** The Close button's name. */
  readonly close: string;
  /** What the dialog says when nothing matches. */
  readonly noResults: string;
  /** What the dialog says when a command it ran could not run. */
  readonly runFailed: string;
  /** The footer that names the shortcut, or undefined when the page has none. */
  readonly footer: string | undefined;
}

/**
 * The dialog's words from `messages`. The field says "place" only when a
 * Search row can follow its text (`withSearch`), and the footer names the
 * shortcut only when the page has one.
 */
export function paletteContent(
  messages: MessageCatalogue,
  withSearch: boolean,
  shortcut?: PaletteShortcut,
): PaletteContent {
  return {
    title: messages.t("palette.title", {}),
    inputLabel: messages.t(
      withSearch ? "palette.input.label" : "palette.input.labelCommands",
      {},
    ),
    close: messages.t("chrome.sheet.close", {}),
    noResults: messages.t("announce.noResults", {}),
    runFailed: messages.t("palette.runFailed", {}),
    footer:
      shortcut === undefined
        ? undefined
        : messages.t("palette.footer", {
            keys: resolveText(messages, shortcut.keys),
          }),
  };
}

/**
 * What is announced for a list of `count` rows: "3 results", "1 result" or, for
 * an empty list, "No results".
 */
export function paletteCountText(
  messages: MessageCatalogue,
  count: number,
): string {
  return count === 0
    ? messages.t("announce.noResults", {})
    : formatMessage(messages, announceSearchResults(count));
}
