// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type Bounds,
  type PaletteCommand,
  shapeInputBounds,
} from "@mapcairn/core";
import type { MapController } from "../../controller/types";
import type { DrawSession } from "../../tools/DrawToolbar/drawSession";
import { SHAPES_GROUP } from "./sdkGroups";

/** The prefix of a shape command's id, which ends with the shape's own id. */
const SHAPE_COMMAND_PREFIX = "mapcairn.drawing.";

/** What the shapes' commands read and call. */
export interface ShapeCommandInputs {
  /** The drawing: the shapes as they are now, and a way to select one. */
  readonly draw: Pick<DrawSession, "getSnapshot" | "select">;
  /** Opens the Draw tool, which a selected shape is edited in. */
  readonly controller: Pick<MapController, "openDraw">;
  /** Shows a box on the map, clear of the chrome. */
  readonly showBox: (bounds: Bounds) => void;
}

/**
 * One command for each finished shape, named by the shape's own name. Running
 * it does what a tap on the shape does, then shows the shape on the map: it
 * selects it and opens Draw on it. A shape still being drawn has no command,
 * and neither has a shape removed since the palette was read. The shapes are
 * read each time the palette reads its commands, and again as one runs.
 */
export function shapeCommands({
  draw,
  controller,
  showBox,
}: ShapeCommandInputs): readonly PaletteCommand[] {
  return draw
    .getSnapshot()
    .state.shapes.filter((shape) => shape.done)
    .map(({ id, label }) => ({
      id: `${SHAPE_COMMAND_PREFIX}${id}`,
      // Host text, so the label is read as written: a plain string that equals
      // a message key would be read as that key.
      title: { key: `${SHAPE_COMMAND_PREFIX}${id}`, text: label },
      group: SHAPES_GROUP,
      run: () => {
        const current = draw
          .getSnapshot()
          .state.shapes.find((shape) => shape.id === id);
        const bounds = current && shapeInputBounds([current]);
        if (!current || !bounds) {
          return;
        }
        draw.select(id);
        controller.openDraw();
        showBox(bounds);
      },
    }));
}
