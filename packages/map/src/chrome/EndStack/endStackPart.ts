// SPDX-License-Identifier: Apache-2.0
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
 * rotate), the "Map controls" group (Locate me, shown only when the host
 * passes its handler, and the group left out when it is not) and the "Zoom controls" group. The zoom group is never placed
 * anywhere else. The tools that open a panel are in the bar (`toolBarPart`).
 *
 * @remarks The stack is drawn by a private element (`EndStackElement`); this
 *   part decides whether the zoom group shows and hands the element what it
 *   shows, with the words it is given. The zoom group follows `shouldShowZoomButtons`:
 *   the user's setting wins; otherwise it shows for a fine pointer unless the
 *   `availableHeight` the chrome measured for the stack is too short. At a zoom limit the
 *   button is `aria-disabled` but stays focusable. The stack does not read the map; the app
 *   passes its state in.
 */
export const endStackPart: LeafPart<"endStack", EndStackPartProps> = {
  element: "endStack",
  className: elementHost,
  configure(stack, props) {
    const { onLocate } = props;
    const zoom = shouldShowZoomButtons({
      setting: props.zoomButtons,
      finePointer: props.finePointer,
      availableHeight: props.availableHeight,
      minHeightForZoom: endStackMinHeightForZoom(
        props.bearing !== 0,
        onLocate === undefined ? 0 : 1,
      ),
    });
    stack.content = props.content;
    stack.bearing = props.bearing;
    stack.hasLocate = onLocate !== undefined;
    stack.locating = props.locating ?? false;
    stack.canZoomIn = props.canZoomIn;
    stack.canZoomOut = props.canZoomOut;
    stack.showZoom = zoom.show;
    stack.zoomYielded = zoom.yieldedToHeight;
    stack.resetBearing = props.onResetBearing;
    stack.locate = onLocate;
    stack.zoomIn = props.onZoomIn;
    stack.zoomOut = props.onZoomOut;
  },
};
