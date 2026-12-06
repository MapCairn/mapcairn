// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { SheetSection } from "@mapcairn/core";
import type { LayersInputs } from "../../layers/layersBinding";
import type { DrawView } from "../../tools/DrawToolbar";
import type { HelpAbout } from "../HelpSection/helpAbout";
import type { HelpShortcuts } from "../HelpSection/helpBinding";
import type { PinDetails } from "../PinSection/pinBinding";

/**
 * What the sheet's content is told from outside: everything inside the sheet,
 * under its own h2 title (`sheetContentParts` turns it into the parts). Most
 * parts are a `section` named by an h3; Layers is a block whose groups are
 * headed in their own right, and Map style is a disclosure row with no heading
 * of its own, followed by its failure note and the Map shape control. For the
 * `settings` and `help` sections that is Settings and Help. Otherwise it is
 * Map style (a row that opens to the basemaps, with the Map shape under it),
 * Layers (only when the host has layers or a catalogue that loads), Pin and
 * Save image. The draw tool's Shapes have a sheet of their own.
 */
export interface SheetContentProps {
  /** The chosen basemap id. */
  readonly basemapId: string;
  /** Called with the basemap id the user chose. */
  readonly onBasemapChange: (id: string) => void;
  /** The pin on the map. With one, the Pin section offers to show its card. */
  readonly pin?: PinDetails;
  /** Drops a pin at the centre of the map. */
  readonly onDropPin: () => void;
  /** Shows the card of the pin on the map, in place of the content. */
  readonly onShowPin: () => void;
  /**
   * The section to bring into view, which also picks what the sheet holds:
   * Settings and Help for `settings` and `help`, and Map style, Layers, Pin and
   * Save image for any other section or none. When it changes, the
   * section scrolls to the top of the sheet and its heading takes focus.
   * Choosing the same section again while the sheet stays open does nothing:
   * the sheet unmounts its content when it closes.
   */
  readonly section?: SheetSection;
  /**
   * What the Layers section is drawn from (`layersPart`). Without it, or for a
   * host whose catalogue was ready with no layers at mount, there is no Layers
   * section; a catalogue that loads shows its state there (loading, failed,
   * empty).
   */
  readonly layersPart?: LayersInputs;
  /** The shapes drawn into a saved map image. Without them the image holds none. */
  readonly imageShapes?: DrawView["shapes"];
  /** The credits drawn into a saved map image (see `creditsLine`). */
  readonly imageCredits?: string;
  /** Where the privacy policy is. Defaults to `/privacy`; an empty string draws no link. */
  readonly privacyHref?: string;
  /** The host's privacy statement for Settings, plain text, shown in place of the default. */
  readonly privacyNote?: string | null;
  /** Starts the first-visit tour from Help. Without it Help offers no tour. */
  readonly onStartTour?: () => void;
  /**
   * The host's About block for Help. Without it Help has none. Its link
   * address must be a trusted http or https one that the host supplies.
   */
  readonly about?: HelpAbout;
  /** Whether the map has a search box. Defaults to true; without one Help leaves out Search. */
  readonly hasSearch?: boolean;
  /** Which of the pin, identify and drawing shortcut lines Help lists. All by default. */
  readonly shortcuts?: HelpShortcuts;
}
