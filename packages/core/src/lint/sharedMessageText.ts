// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageKey } from "../ports/messages";

/** Keys whose English text is the same on purpose, with the reason one key would not serve. */
export interface SharedTextGroup {
  /** Every key in the group; two or more. */
  readonly keys: readonly MessageKey[];
  /** Why a translator or host may need to word these apart. */
  readonly reason: string;
}

/**
 * The groups of keys that hold identical English text and stay separate. A
 * message shown or announced in more than one place has one key; a group is
 * listed here only when the keys name different things, or play different
 * roles (a sheet title, a button, a dialog title), so another language or a
 * host may word them differently. `sharedMessageText.test.ts` fails on an
 * identical pair that is not listed, and on a listed group that no longer
 * shares its text.
 */
export const SHARED_TEXT_GROUPS: readonly SharedTextGroup[] = [
  {
    keys: ["settings.theme.dark", "basemap.dark.name"],
    reason: "a theme choice and the name of a basemap",
  },
  {
    keys: ["settings.privacy.link", "privacy.title"],
    reason: "a link in the Settings sheet and the title of the privacy page",
  },
  {
    keys: ["describe.tilesUnavailable", "layers.status.loadFailedNetwork"],
    reason: "the basemap's tiles failed, and a data layer failed",
  },
  {
    keys: ["panels.help.searchHeading", "tools.search.label"],
    reason: "a heading in the help text and the name of the search field",
  },
  {
    keys: ["panels.help.drawingHeading", "tools.draw.region"],
    reason: "a heading in the help text and the name of the drawing region",
  },
  {
    keys: ["app.sheetTitle.directions", "chrome.bar.directions"],
    reason: "the title of a sheet and the name of its button",
  },
  {
    keys: ["app.sheetTitle.settings", "chrome.bar.settings"],
    reason: "the title of a sheet and the name of its button",
  },
  {
    keys: ["app.sheetTitle.layers", "chrome.bar.layers", "layers.title"],
    reason:
      "the title of a sheet, the name of its button and its panel heading",
  },
  {
    keys: ["tools.draw.toolbar", "chrome.bar.draw"],
    reason:
      "the name of the drawing toolbar and the name of the button that opens it",
  },
  {
    keys: ["palette.title", "chrome.bar.commands"],
    reason: "the title of the command palette and the name of its button",
  },
  {
    keys: ["tools.draw.undo", "layers.turnOff.undo"],
    reason: "undoing a drawing edit and undoing turning a layer off",
  },
  {
    keys: ["tools.pin.heading", "tools.directions.droppedPin"],
    reason:
      "the heading of the pin panel and the name of a dropped pin as a stop",
  },
  {
    keys: ["tools.search.places", "tools.directions.searchPlaceholder"],
    reason: "the search field's label and a stop field's placeholder",
  },
  {
    keys: ["layers.key.toggle", "layers.key.chip"],
    reason:
      "the accessible name of the key button and the short text it shows, which a language may abbreviate",
  },
  {
    keys: ["layer.earthquakes.sort.newest", "layer.gdacs.sort.newest"],
    reason: "each data layer owns its own text, so a layer can change alone",
  },
];
