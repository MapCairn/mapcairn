// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { shouldShowZoomButtons } from "@mapcairn/core";
import { useLayoutEffect, useRef } from "react";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import { useFocusTarget } from "../focusRegistry";
import { elementHost } from "./EndStack.css";
import type { EndStackElement } from "./EndStackElement";
import type { EndStackContent } from "./endStackContent";
import { endStackMinHeightForZoom } from "./endStackHeight";

/** The Directions button, shown only when the host offers directions. */
export interface EndStackDirections {
  /** The directions panel is open. */
  readonly active: boolean;
  /** The id of the sheet or panel that Directions opens. */
  readonly controls: string;
  /** Opens the directions panel, or closes it when `active`. */
  readonly onToggle: () => void;
}

/** Props for {@link EndStack}. The app passes map state from `useMap()`. */
export interface EndStackProps {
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
   * it. Left out, the stack has all the room it needs.
   */
  readonly availableHeight?: number;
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

/**
 * The end-stack slot content, a landmark named "Map tools" holding, top to
 * bottom: the compass (only while the map is rotated and the engine can
 * rotate), the "Map controls" group (Map options, Measure, Directions and Draw
 * shapes, Locate me and Settings, each shown only when the host passes what it
 * needs, and the group left out when none is shown) and the "Zoom
 * controls" group. The zoom group is never placed anywhere else.
 *
 * @remarks The stack is drawn by a private element (`EndStackElement`); this
 *   part decides whether the zoom group shows and hands the element what it
 *   shows, with the words it is given. The zoom group follows `shouldShowZoomButtons`:
 *   the user's setting wins; otherwise it shows for a fine pointer unless the
 *   `availableHeight` the chrome measured for the stack is too short. At a zoom limit the
 *   button is `aria-disabled` but stays focusable. Map options, Measure,
 *   Directions, Draw shapes and Settings register as focus targets, so
 *   closing their surfaces returns focus to them. The stack does not read the
 *   map; the app passes its state in.
 */
export function EndStack({
  content,
  zoomButtons,
  finePointer,
  availableHeight = Number.POSITIVE_INFINITY,
  bearing,
  onResetBearing,
  mapOptionsOpen = false,
  mapOptionsControls,
  onMapOptions,
  settingsOpen = false,
  settingsControls,
  onSettings,
  measuring = false,
  onMeasure,
  directions,
  drawing = false,
  onDraw,
  locating = false,
  onLocate,
  canZoomIn,
  canZoomOut,
  onZoomIn,
  onZoomOut,
}: EndStackProps) {
  const stackRef = useRef<EndStackElement>(null);
  const registerMapOptions = useFocusTarget("map-options");
  const registerSettings = useFocusTarget("settings");
  const registerMeasure = useFocusTarget("measure");
  const registerDirections = useFocusTarget("directions");
  const registerDraw = useFocusTarget("draw");
  const elements = useLoadedPrivateElements();

  // The buttons are the element's own nodes, so they exist once the element (a
  // child, whose layout effect ran first) has drawn. A button that goes with
  // its tool is released, and the registry ignores one that has left the page,
  // so nothing is undone when the stack goes.
  useLayoutEffect(() => {
    const stack = stackRef.current;
    registerMapOptions(stack?.focusTargetButton("map-options") ?? null);
    registerMeasure(stack?.focusTargetButton("measure") ?? null);
    registerDirections(stack?.focusTargetButton("directions") ?? null);
    registerDraw(stack?.focusTargetButton("draw") ?? null);
    registerSettings(stack?.focusTargetButton("settings") ?? null);
  });

  if (elements.status !== "ready") {
    return null;
  }
  const zoom = shouldShowZoomButtons({
    setting: zoomButtons,
    finePointer,
    availableHeight,
    minHeightForZoom: endStackMinHeightForZoom(
      bearing !== 0,
      directions !== undefined,
      onDraw !== undefined,
      [onMapOptions, onMeasure, onLocate, onSettings].filter(
        (handler) => handler !== undefined,
      ).length,
    ),
  });
  return (
    <PrivatePart<EndStackElement>
      tag={elements.value.endStack}
      className={elementHost}
      elementRef={stackRef}
      configure={(stack) => {
        stack.content = content;
        stack.bearing = bearing;
        stack.hasMapOptions = onMapOptions !== undefined;
        stack.mapOptionsOpen = mapOptionsOpen;
        stack.mapOptionsControls = mapOptionsControls;
        stack.hasMeasure = onMeasure !== undefined;
        stack.measuring = measuring;
        stack.hasDirections = directions !== undefined;
        stack.directionsActive = directions?.active === true;
        stack.directionsControls = directions?.controls;
        stack.hasDraw = onDraw !== undefined;
        stack.drawing = drawing;
        stack.hasLocate = onLocate !== undefined;
        stack.locating = locating;
        stack.hasSettings = onSettings !== undefined;
        stack.settingsOpen = settingsOpen;
        stack.settingsControls = settingsControls;
        stack.canZoomIn = canZoomIn;
        stack.canZoomOut = canZoomOut;
        stack.showZoom = zoom.show;
        stack.zoomYielded = zoom.yieldedToHeight;
        stack.resetBearing = onResetBearing;
        stack.toggleMapOptions = onMapOptions;
        stack.toggleMeasure = onMeasure;
        stack.toggleDirections = directions?.onToggle;
        stack.toggleDraw = onDraw;
        stack.locate = onLocate;
        stack.toggleSettings = onSettings;
        stack.zoomIn = onZoomIn;
        stack.zoomOut = onZoomOut;
      }}
    />
  );
}
