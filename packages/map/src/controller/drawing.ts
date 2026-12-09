// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { openSheet, startDraw, stopDraw } from "@mapcairn/core";
import { createKeptTool } from "./keptTool";
import type { Surfaces } from "./surfaces";
import type { Drawing } from "./types";

/**
 * The draw tool of one map: when it is open, and when an unfinished shape goes.
 * The shapes themselves stay.
 */
export function createDrawing(surfaces: Surfaces, drawing: Drawing) {
  const tool = createKeptTool(surfaces, {
    surface: "draw",
    start: startDraw,
    stop: stopDraw,
    resumes: (state) => state.resumeDraw,
    discard: drawing.discardDraft,
  });
  return {
    ...tool,
    /** Opens the tool, or leaves it open: unlike `toggle`, it never ends one. */
    open: (): void => {
      if (!tool.isOpen()) {
        surfaces.dispatch(startDraw());
      }
    },
    /** Ends the tool as `finish` does, only when it is the open one, so nothing else closes. */
    close: (): void => {
      if (tool.isOpen()) {
        tool.finish();
      }
    },
    /** Ends the tool only when it is the open one, and expects no focus to move back. */
    closeQuietly: (): void => {
      if (tool.isOpen()) {
        surfaces.dispatch(stopDraw());
      }
    },
    /** Opens the sheet on the Shapes section, over the drawing. */
    openShapes: (): void => {
      surfaces.dispatch(openSheet("shapes"));
    },
  };
}
