// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { FocusTargets } from "../focusTargets";
import type { EndStackContent } from "./endStackContent";

/** What the end stack is told: its focus targets, the words it shows and the map and chrome state it reflects. The tools that open a panel are in the bar (`ToolBarProps`). The stack reads neither the services nor the map. */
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
  /** Measuring is on. */
  readonly measuring?: boolean;
  /** Turns measuring on or off. Leaving it out hides the Measure button. */
  readonly onMeasure?: () => void;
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
