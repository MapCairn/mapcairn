// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LeafPart } from "../../lit/leafPart";
import { elementHost } from "./MeasureToolbar.css";
import type { MeasureToolbarProps } from "./measureToolbarProps";

/** The measure toolbar as a part: the toolbar element, set from {@link MeasureToolbarProps}. */
export const measureToolbarPart: LeafPart<"measure", MeasureToolbarProps> = {
  element: "measure",
  className: elementHost,
  configure(
    toolbar,
    { content, direction, measure, onAddPointAtCentre, onDone },
  ) {
    toolbar.content = content;
    toolbar.mode = measure.mode;
    toolbar.readout = measure.readout;
    toolbar.empty = measure.points.length === 0;
    toolbar.direction = direction;
    toolbar.setMode = measure.setMode;
    toolbar.addPoint = onAddPointAtCentre;
    toolbar.undo = measure.undo;
    toolbar.clear = measure.clear;
    toolbar.done = onDone;
  },
};
