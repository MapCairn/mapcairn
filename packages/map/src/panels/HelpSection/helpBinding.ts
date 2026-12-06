// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapKeyOptions, ShippedKeyHelpEntry } from "@mapcairn/core";
import { memoLast } from "../../lit/memoLast";
import type { PartBinding } from "../SheetContent/partBinding";
import type { HelpSectionElement } from "./HelpSectionElement";
import type { HelpAbout } from "./helpAbout";
import { type HelpContent, helpContent } from "./helpContent";

/**
 * Which shortcut lines Help lists: `pin` (P), `identify` (I) and `drawing`
 * (the Drawing group), each true by default. A map without that tool sets it
 * false so Help lists only keys that work. The palette's line is listed only
 * when `palette` gives it.
 */
export interface HelpShortcuts extends MapKeyOptions {
  /** The Drawing group of the keyboard help. */
  readonly drawing?: boolean;
  /** The line for the shortcut that opens the command palette, when the map has it. */
  readonly palette?: ShippedKeyHelpEntry;
}

/** What the Help section is drawn from. */
export interface HelpInputs {
  /**
   * Whether the primary pointer is fine, which is what shows the Keyboard
   * group. A keyboard attached to a touch device is not detected, so the same
   * shortcuts stay in the map's own hidden keyboard instructions.
   */
  readonly finePointer: boolean;
  /** Starts the first-visit tour. Without it Help offers no tour. */
  readonly startTour?: () => void;
  /**
   * The host's About block, shown below the other subsections. Without it Help
   * has none. Its link address must be a trusted http or https one that the
   * host supplies; any other address leaves the link out.
   */
  readonly about?: HelpAbout;
  /** Whether the map has a search box; without one Help leaves out Search. */
  readonly hasSearch: boolean;
  /** Which of the pin, identify and drawing shortcut lines to list. */
  readonly shortcuts: HelpShortcuts;
}

/** Hands the Help section what it says, its About block and the tour. */
export function createHelpBinding(): PartBinding<
  HelpSectionElement,
  HelpInputs
> {
  const content = memoLast<HelpContent>();
  return {
    draw(help, inputs, { headingId, messages }) {
      const { finePointer, startTour, about, hasSearch, shortcuts } = inputs;
      const hasTour = startTour !== undefined;
      const { pin, identify, drawing, palette } = shortcuts;
      help.headingId = headingId;
      help.content = content(
        [
          messages,
          finePointer,
          hasTour,
          hasSearch,
          pin,
          identify,
          drawing,
          palette?.keys,
        ],
        () =>
          helpContent(messages, {
            finePointer,
            hasTour,
            hasSearch,
            shortcuts: { pin, identify, drawing, palette },
          }),
      );
      help.about = about;
      help.startTour = startTour;
    },
  };
}
