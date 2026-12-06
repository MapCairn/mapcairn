// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  DRAW_KEY_HELP,
  type MapKeyOptions,
  type MessageCatalogue,
  mapKeyHelp,
  resolveText,
  type ShippedKeyHelpEntry,
} from "@mapcairn/core";

/** One shortcut line: the keys to press, then what they do, in words. */
export interface HelpShortcutLine {
  readonly keys: string;
  readonly description: string;
}

/** A topic of Help, with every word already looked up in the catalogue. */
export interface HelpSubsection {
  /** The topic's test id, for the topics that have one. */
  readonly testId?: string;
  readonly heading: string;
  /** The topic's running text. */
  readonly text?: string;
  /** The topic's shortcuts, drawn as a description list. */
  readonly shortcuts?: readonly HelpShortcutLine[];
  /** The label of the button that starts the first-visit tour. Only the tour topic has one. */
  readonly tourAction?: string;
}

/** What Help says, apart from the host's About block, in the active language. */
export interface HelpContent {
  /** The section's heading. */
  readonly title: string;
  /** The topics, in the order Help draws them. */
  readonly subsections: readonly HelpSubsection[];
  /** Said, hidden, after the label of a link that opens a new tab. */
  readonly newTabNote: string;
}

/** What decides which topics Help has. */
export interface HelpContentOptions {
  /** Whether the primary pointer is fine, the sign of a keyboard. */
  readonly finePointer: boolean;
  /** Whether the host can start the first-visit tour. */
  readonly hasTour: boolean;
  /** Whether the map has a search box. */
  readonly hasSearch: boolean;
  /** Which of the pin, identify and drawing shortcut lines to list, and the palette's line when the map has that shortcut. */
  readonly shortcuts: MapKeyOptions & {
    readonly drawing?: boolean;
    readonly palette?: ShippedKeyHelpEntry;
  };
}

/**
 * The topics of Help and their words, looked up by key in the catalogue. The
 * Keyboard and Drawing topics are for a fine pointer only, and each of the
 * shortcut lines that a map without the tool would not honour is left out.
 */
export function helpContent(
  messages: MessageCatalogue,
  { finePointer, hasTour, hasSearch, shortcuts }: HelpContentOptions,
): HelpContent {
  const { t } = messages;
  const lines = (
    entries: ReturnType<typeof mapKeyHelp>,
  ): readonly HelpShortcutLine[] =>
    entries.map((entry) => ({
      keys: resolveText(messages, entry.keys),
      description: resolveText(messages, entry.description),
    }));
  const subsections: HelpSubsection[] = [];
  if (hasTour) {
    subsections.push({
      heading: t("panels.help.tourHeading", {}),
      text: t("panels.help.tourDescription", {}),
      tourAction: t("panels.help.tourStart", {}),
    });
  }
  if (hasSearch) {
    subsections.push({
      testId: "help-search",
      heading: t("panels.help.searchHeading", {}),
      text: t("panels.help.searchDescription", {}),
    });
  }
  if (finePointer) {
    subsections.push({
      testId: "help-keyboard",
      heading: t("panels.help.keyboardHeading", {}),
      shortcuts: lines([
        ...mapKeyHelp(shortcuts),
        ...(shortcuts.palette === undefined ? [] : [shortcuts.palette]),
      ]),
    });
  }
  if (finePointer && shortcuts.drawing !== false) {
    subsections.push({
      testId: "help-drawing",
      heading: t("panels.help.drawingHeading", {}),
      shortcuts: lines(DRAW_KEY_HELP),
    });
  }
  subsections.push({
    heading: t("panels.help.accessibilityHeading", {}),
    text: t("panels.help.accessibilityDescription", {}),
  });
  return {
    title: t("panels.help.title", {}),
    subsections,
    newTabNote: t("layers.card.opensInNewTab", {}),
  };
}
