// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { SheetSection } from "@mapcairn/core";
import type { DataLayers } from "../../layers/useDataLayers";
import type { UseDraw } from "../../tools/DrawToolbar";
import type { HelpAbout } from "../HelpSection/helpAbout";
import type { HelpShortcuts } from "../HelpSection/helpBinding";
import type { PinDetails } from "../PinSection/pinBinding";

/**
 * What the sheet's content is told from outside: everything inside the sheet,
 * under its own h2 title, each part a `section` named by an h3
 * (`useSheetContentParts` turns it into the parts). For the `settings` and
 * `help` sections that is Settings and Help. Otherwise it is Basemap, Pin,
 * Layers (only when the host has layers or a catalogue that loads), Shapes
 * (only when the host offers drawing) and Save image.
 */
export interface SheetContentProps {
  /** The chosen basemap id. */
  readonly basemapId: string;
  /** Called with the basemap id the user chose. */
  readonly onBasemapChange: (id: string) => void;
  /** The pin on the map, drawn as a card in the Pin section. Without one the section has no card and no note. */
  readonly pin?: PinDetails;
  /** Drops a pin at the centre of the map. */
  readonly onDropPin: () => void;
  /**
   * The section to bring into view, which also picks what the sheet holds:
   * Settings and Help for `settings` and `help`, and Basemap, Pin, Layers,
   * Shapes and Save image for any other section or none. When it changes, the
   * section scrolls to the top of the sheet and its heading takes focus.
   * Choosing the same section again while the sheet stays open does nothing:
   * the sheet unmounts its content when it closes.
   */
  readonly section?: SheetSection;
  /**
   * The data layers, from `useDataLayersOf`. Without it, or for a host whose
   * catalogue was ready with no layers at mount, there is no Layers section;
   * a catalogue that loads shows its state there (loading, failed, empty).
   */
  readonly layers?: DataLayers;
  /**
   * The drawing, from `useDrawOf`. Without it there is no Shapes section.
   */
  readonly draw?: UseDraw;
  /** Called after "Show on map" in the Layers section, so the host can make room for the map. */
  readonly onShowOnMap?: () => void;
  /** Whether the Layers section offers "Turn off all layers" and the Undo after it. Defaults to true. */
  readonly showTurnOffAll?: boolean;
  /** The line above the layers, in place of "Open data from public providers", for a host whose layers are not that. */
  readonly intro?: string;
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
