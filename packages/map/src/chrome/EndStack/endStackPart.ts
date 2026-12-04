// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { shouldShowZoomButtons } from "@mapcairn/core";
import type { LeafPart } from "../../lit/leafPart";
import { elementHost } from "./EndStack.css";
import { endStackMinHeightForZoom } from "./endStackHeight";
import type { EndStackProps } from "./endStackProps";

/** What {@link endStackPart} sets its element from: the stack's props, less the focus targets, which only the chrome reads. */
export type EndStackPartProps = Omit<EndStackProps, "focus">;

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
 *   Directions, Draw shapes and Settings register as focus targets (the chrome
 *   calls `registerEndStackTargets` after each set), so closing their surfaces
 *   returns focus to them. The stack does not read the map; the app passes its
 *   state in.
 */
export const endStackPart: LeafPart<"endStack", EndStackPartProps> = {
  element: "endStack",
  className: elementHost,
  configure(stack, props) {
    const {
      directions,
      onMapOptions,
      onMeasure,
      onDraw,
      onLocate,
      onSettings,
    } = props;
    const zoom = shouldShowZoomButtons({
      setting: props.zoomButtons,
      finePointer: props.finePointer,
      availableHeight: props.availableHeight,
      minHeightForZoom: endStackMinHeightForZoom(
        props.bearing !== 0,
        directions !== undefined,
        onDraw !== undefined,
        [onMapOptions, onMeasure, onLocate, onSettings].filter(
          (handler) => handler !== undefined,
        ).length,
      ),
    });
    stack.content = props.content;
    stack.bearing = props.bearing;
    stack.hasMapOptions = onMapOptions !== undefined;
    stack.mapOptionsOpen = props.mapOptionsOpen ?? false;
    stack.mapOptionsControls = props.mapOptionsControls;
    stack.hasMeasure = onMeasure !== undefined;
    stack.measuring = props.measuring ?? false;
    stack.hasDirections = directions !== undefined;
    stack.directionsActive = directions?.active === true;
    stack.directionsControls = directions?.controls;
    stack.hasDraw = onDraw !== undefined;
    stack.drawing = props.drawing ?? false;
    stack.hasLocate = onLocate !== undefined;
    stack.locating = props.locating ?? false;
    stack.hasSettings = onSettings !== undefined;
    stack.settingsOpen = props.settingsOpen ?? false;
    stack.settingsControls = props.settingsControls;
    stack.canZoomIn = props.canZoomIn;
    stack.canZoomOut = props.canZoomOut;
    stack.showZoom = zoom.show;
    stack.zoomYielded = zoom.yieldedToHeight;
    stack.resetBearing = props.onResetBearing;
    stack.toggleMapOptions = onMapOptions;
    stack.toggleMeasure = onMeasure;
    stack.toggleDirections = directions?.onToggle;
    stack.toggleDraw = onDraw;
    stack.locate = onLocate;
    stack.toggleSettings = onSettings;
    stack.zoomIn = props.onZoomIn;
    stack.zoomOut = props.onZoomOut;
  },
};
