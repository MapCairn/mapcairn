// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { SheetSection } from "@mapcairn/core";
import type { LayersInputs } from "../../layers/layersBinding";
import type { PinInputs } from "../../panels/PinSection/pinBinding";
import type { SheetParts } from "../../panels/SheetContent/sheetParts";
import type { DirectionsPanelInputs } from "../../tools/Directions/directionsPanelBinding";

/** What the sheet's content element draws, and when it brings a section into view. */
export interface SheetContentBody {
  /** The parts to draw, in one order, each with what it is drawn from. */
  readonly parts: SheetParts;
  /**
   * The section to bring into view, which the sheet moves focus to when it
   * changes while the sheet stays open. Choosing the same section again does
   * nothing, and closing the sheet forgets it.
   */
  readonly section?: SheetSection;
}

/** The way back from what replaced the panel's content. */
export interface SheetBack {
  /** The button's words. */
  readonly label: string;
  readonly press: () => void;
}

/**
 * What replaces the panel's content for a while, under its own title, such as a
 * feature's card or the pin's. The content stays drawn, hidden, so it is as it
 * was left when the person goes back.
 */
export interface SheetTakeover {
  /** Names what is shown, so that focus follows when it changes. */
  readonly key: string;
  /** The panel's title while this is shown. */
  readonly title: string;
  /** The way back, or undefined where there is nowhere to go back to. */
  readonly back: SheetBack | undefined;
  /** What the layers found, whose card or list is shown. */
  readonly found?: LayersInputs;
  /** The pin, whose card is shown. */
  readonly pin?: PinInputs;
}

/**
 * What the sheet holds below its title. The sheet draws each part it is given,
 * so it holds no rule about which one is open: its parent hands over one.
 */
export interface SheetBody {
  /** The sheet's content: Settings and Help, or Basemap, Pin, Layers, Shapes and Save image. */
  readonly content?: SheetContentBody;
  /** The Directions panel. */
  readonly directions?: DirectionsPanelInputs;
  /** What is shown in place of the content. */
  readonly takeover?: SheetTakeover;
}
