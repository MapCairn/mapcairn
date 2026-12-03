// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { shouldShowZoomButtons } from "@mapcairn/core";
import type { LeafPart } from "../../lit/leafPart";
import type { EndStackProps } from "./EndStack";
import { elementHost } from "./EndStack.css";
import { endStackMinHeightForZoom } from "./endStackHeight";

/** What {@link endStackPart} sets its element from: the stack's props, less the focus targets, which only the wrapper reads. */
export type EndStackPartProps = Omit<EndStackProps, "focus">;

/** The end stack as a part: the stack element, set from {@link EndStackPartProps}. */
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
