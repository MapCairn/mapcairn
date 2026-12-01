// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { SheetSection } from "@mapcairn/core";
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

/**
 * What the sheet holds below its title. The sheet draws each part it is given,
 * so it holds no rule about which one is open: its parent hands over one.
 */
export interface SheetBody {
  /** The sheet's content: Settings and Help, or Basemap, Pin, Layers, Shapes and Save image. */
  readonly content?: SheetContentBody;
  /** The Directions panel. */
  readonly directions?: DirectionsPanelInputs;
}
