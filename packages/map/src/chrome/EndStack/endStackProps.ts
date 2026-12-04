// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { FocusTargets } from "../focusTargets";
import type { EndStackContent } from "./endStackContent";

/** The Directions button, shown only when the host offers directions. */
export interface EndStackDirections {
  /** The directions panel is open. */
  readonly active: boolean;
  /** The id of the sheet or panel that Directions opens. */
  readonly controls: string;
  /** Opens the directions panel, or closes it when `active`. */
  readonly onToggle: () => void;
}

/** What the end stack is told: its focus targets, the words it shows and the map and chrome state it reflects. The stack reads neither the services nor the map. */
export interface EndStackProps {
  /**
   * The chrome's focus targets, where the buttons that open surfaces register
   * themselves so closing a surface can put focus back on one.
   */
  readonly focus: FocusTargets;
  /**
   * Every word of the stack, with the landmark's name. Hand over the same
   * object until a word changes, or the stack draws again on every commit.
   */
  readonly content: EndStackContent;
  /**
   * The user's zoom buttons setting: true always shows them, false never
   * does, and null follows the device and the stack's height.
   */
  readonly zoomButtons: boolean | null;
  /** The device has a fine pointer, which shows the zoom buttons by default. */
  readonly finePointer: boolean;
  /**
   * The height, in CSS pixels, the chrome leaves for the stack. Below the
   * height the buttons need, the zoom group yields unless the setting forces
   * it. Pass `Number.POSITIVE_INFINITY` for no limit.
   */
  readonly availableHeight: number;
  /** Map bearing in degrees clockwise from north. */
  readonly bearing: number;
  /** Turns the map back to north. The compass button that calls it is shown only while the bearing is not zero. */
  readonly onResetBearing: () => void;
  /**
   * The sheet or panel that Map options opens is the open surface. False
   * while Settings is open, and while a pin card or Directions is shown in the
   * sheet.
   */
  readonly mapOptionsOpen?: boolean;
  /** The id of the sheet or panel that Map options opens. Without it the button sets no `aria-controls`. */
  readonly mapOptionsControls?: string;
  /** Opens or closes the Map options sheet or panel. Leaving it out hides the Map options button. */
  readonly onMapOptions?: () => void;
  /** The settings sheet or panel (Settings and Help) is open. */
  readonly settingsOpen?: boolean;
  /** The id of the sheet or panel that Settings opens. Without it the button sets no `aria-controls`. */
  readonly settingsControls?: string;
  /** Opens or closes the settings sheet or panel. Leaving it out hides the Settings button. */
  readonly onSettings?: () => void;
  /** Measuring is on. */
  readonly measuring?: boolean;
  /** Turns measuring on or off. Leaving it out hides the Measure button. */
  readonly onMeasure?: () => void;
  /**
   * The Directions button, between Measure and Locate me. Leave it out and
   * the button is not shown, for a host with no routing service.
   */
  readonly directions?: EndStackDirections;
  /**
   * Draw is on. With `onDraw`, the stack shows a Draw shapes button between
   * Measure and Locate me; without it the button is left out.
   */
  readonly drawing?: boolean;
  /** Turns drawing on or off. Leaving it out hides the Draw shapes button. */
  readonly onDraw?: () => void;
  /** A location request is in progress. Presses are ignored meanwhile. */
  readonly locating?: boolean;
  /**
   * Asks for the person's location. Called only from a press, because the
   * browser may prompt. Leaving it out hides the Locate me button.
   */
  readonly onLocate?: () => void;
  /** False at the maximum zoom, which disables the Zoom in button. */
  readonly canZoomIn: boolean;
  /** False at the minimum zoom, which disables the Zoom out button. */
  readonly canZoomOut: boolean;
  /** Zooms the map in one step. */
  readonly onZoomIn: () => void;
  /** Zooms the map out one step. */
  readonly onZoomOut: () => void;
}
