// SPDX-License-Identifier: AGPL-3.0-only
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
  return {
    ...createKeptTool(surfaces, {
      surface: "draw",
      start: startDraw,
      stop: stopDraw,
      resumes: (state) => state.resumeDraw,
      discard: drawing.discardDraft,
    }),
    /** Opens the sheet on the Shapes section, over the drawing. */
    openShapes: (): void => {
      surfaces.dispatch(openSheet("shapes"));
    },
  };
}
