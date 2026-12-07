// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { canRemoveVertex, type DrawShape } from "@mapcairn/core";
import type { LeafPart } from "../../lit/leafPart";
import { elementHost } from "./DrawToolbar.css";
import { selectedGroupOf } from "./drawToolbarContent";
import type { DrawToolbarProps } from "./drawToolbarProps";

/** What {@link drawToolbarPart} sets its element from: the toolbar's props, less the focus targets, which only the chrome element reads. */
export type DrawToolbarPartProps = Omit<DrawToolbarProps, "focus">;

/** The draw toolbar as a part: the toolbar element, set from {@link DrawToolbarPartProps}. */
export const drawToolbarPart: LeafPart<"draw", DrawToolbarPartProps> = {
  element: "draw",
  className: elementHost,
  configure(
    toolbar,
    { content, messages, direction, draw, onDone, onOpenShapes },
  ) {
    const { draft, selected, selection } = draw;
    const drawing = draft !== null;
    const vertex = selection?.vertex ?? null;
    const open: DrawShape | null = draft ?? selected;
    const group = selectedGroupOf(messages, selected, drawing, vertex);
    toolbar.content = content;
    toolbar.mode = draw.mode;
    toolbar.status = draw.status;
    toolbar.measure = draw.measure;
    toolbar.issue = draw.issueMessage;
    toolbar.drawing = drawing;
    toolbar.selected = selected !== null;
    toolbar.vertexSelected = vertex !== null;
    toolbar.hasShapes = draw.shapes.length > 0;
    toolbar.canRemovePoint = open !== null && canRemoveVertex(open);
    toolbar.canUndo = draw.canUndo;
    toolbar.canRedo = draw.canRedo;
    toolbar.groupKind = group.kind;
    toolbar.groupLabel = group.label;
    toolbar.groupCaption = group.caption;
    toolbar.direction = direction;
    toolbar.setMode = draw.setMode;
    toolbar.addPoint = draw.placeAtCentre;
    toolbar.undo = draw.undo;
    toolbar.redo = draw.redo;
    toolbar.cancel = draw.cancel;
    toolbar.deleteSelected = draw.deleteSelected;
    toolbar.openShapes = onOpenShapes;
    toolbar.finish = draw.finish;
    toolbar.done = onDone;
    toolbar.stepVertex = draw.stepVertex;
    toolbar.insertPoint = draw.insertAtCentre;
    toolbar.removePoint = draw.removeVertex;
    toolbar.scaleRadius = draw.scaleRadius;
    toolbar.radiusToCentre = draw.setRadiusToCentre;
    toolbar.keyCommand = draw.keyCommand;
  },
};
