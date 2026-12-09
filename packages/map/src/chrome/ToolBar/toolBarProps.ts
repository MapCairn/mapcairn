// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { FocusTargets } from "../focusTargets";
import type { ToolBarContent } from "./toolBarContent";

/** One button of the bar, offered by the host: what it shows and what pressing it does. */
export interface ToolBarTool {
  /** The surface the button opens is the open one, which the button says through `aria-expanded` or `aria-pressed`. */
  readonly open: boolean;
  /** The id of the sheet or panel the button opens, for `aria-controls`. Without it the button sets none. */
  readonly controls?: string;
  /** Opens the surface, or closes it while `open`. */
  readonly onToggle: () => void;
}

/**
 * The Commands button, which opens a dialog and so says neither that it is
 * expanded nor that it is pressed. It is not a focus target: the palette puts
 * focus back where it was opened from.
 */
export interface ToolBarCommands {
  /**
   * Whether the search pill also draws a Commands button. The bar then draws
   * its own only where the chrome is too narrow for the pill's (see
   * `commandsRoom`), and otherwise always.
   */
  readonly inPill: boolean;
  /** The value of `aria-keyshortcuts`, naming the shortcut that does the same. */
  readonly keyShortcuts: string;
  /** Opens the command palette. */
  readonly onOpen: () => void;
}

/**
 * What the bar is told: its focus targets, its words and, for each of its
 * buttons, whether the host offers it. A button left out is not drawn, and the
 * bar is not drawn at all when none is offered. The bar reads neither the
 * services nor the map.
 */
export interface ToolBarProps {
  /**
   * The chrome's focus targets, where the buttons register themselves so that
   * closing a surface can put focus back on the button that opened it.
   */
  readonly focus: FocusTargets;
  /**
   * Every word of the bar, with the landmark's name. Hand over the same object
   * until a word changes, or the bar draws again on every commit.
   */
  readonly content: ToolBarContent;
  /** The Layers button. It opens the panel of layers, Map style and Save image. */
  readonly layers?: ToolBarTool;
  /** The Directions button. */
  readonly directions?: ToolBarTool;
  /** The Draw button. */
  readonly draw?: ToolBarTool;
  /** The Settings button. */
  readonly settings?: ToolBarTool;
  /** The Commands button, last in the bar. */
  readonly commands?: ToolBarCommands;
}
