// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageCatalogue, ReadingDirection } from "@mapcairn/core";
import { useLayoutEffect, useRef } from "react";
import type { FocusTargets } from "../../chrome/focusTargets";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import { elementHost } from "./DrawToolbar.css";
import type { DrawToolbarElement } from "./DrawToolbarElement";
import { type DrawToolbarContent, selectedGroupOf } from "./drawToolbarContent";
import type { UseDraw } from "./useDraw";

/** Props for {@link DrawToolbar}. */
export interface DrawToolbarProps {
  /** The chrome's focus targets, where the Shapes button registers itself. */
  readonly focus: FocusTargets;
  /**
   * Every word of the toolbar that does not depend on the shapes, with the
   * landmark's name (`drawToolbarContent`). Hand over the same object until a
   * word changes, or the toolbar draws again on every commit.
   */
  readonly content: DrawToolbarContent;
  /** The catalogue the selected shape's group and its words are looked up in. */
  readonly messages: MessageCatalogue;
  /** The page's reading direction, which the switch's arrow keys follow. */
  readonly direction: ReadingDirection;
  /** The drawing state from `useDrawOf`. */
  readonly draw: UseDraw;
  /** Called by "Done". */
  readonly onDone: () => void;
  /** Called by "Shapes and export", which opens the list of shapes in the sheet. */
  readonly onOpenShapes: () => void;
}

/**
 * The draw toolbar: a switch for what to draw, the name and measures of the
 * shape under way or selected, buttons to add a point at the map centre, undo,
 * redo, cancel or delete, open the list of shapes and finish, and a group of
 * controls for the selected shape. It sits in a landmark named "Drawing", so
 * it is inside a landmark wherever the host places it.
 *
 * On mount focus moves to the chosen shape type, because the person has just
 * chosen Draw and the next thing to do is here. The bottom-centre slot it sits
 * in is what the slots below it ride above. The toolbar registers its Shapes
 * button as a focus target, so closing the sheet over a drawing puts focus
 * back on it.
 * @remarks Every pointer action has a button: Add point at map centre places a
 *   point (or moves the selected one), Previous and Next point select, the
 *   group moves, adds and removes points, and the circle group sets the
 *   radius. The arrow keys move the selected point from the map, or while
 *   focus is in the selected shape's group, and Escape and the undo keys work
 *   from anywhere in the toolbar. The primary button is Finish while a shape
 *   is being drawn and Done otherwise, in one element, so focus stays put when
 *   it changes. Cancel and Delete are one button for the same reason. The
 *   button keeps the width of the longer label and its check mark in both
 *   states, so the row does not wrap, and the toolbar does not change height,
 *   when the label changes.
 *
 *   The toolbar is drawn by a private element (`DrawToolbarElement`); this
 *   part takes its words, the catalogue and the reading direction as
 *   properties, takes the drawing state (`useDrawOf`, which the map overlay
 *   shares) and hands the element what it shows and a callback for each thing
 *   a person can do.
 */
export function DrawToolbar({
  focus,
  content,
  messages,
  direction,
  draw,
  onDone,
  onOpenShapes,
}: DrawToolbarProps) {
  const toolbarRef = useRef<DrawToolbarElement>(null);
  const elements = useLoadedPrivateElements();

  // The Shapes button is the element's own node, so it exists once the element
  // (a child, whose layout effect ran first) has drawn. The registry ignores a
  // control that has left the page, so nothing is undone when the toolbar goes.
  useLayoutEffect(() => {
    focus.register("draw-shapes", toolbarRef.current?.shapesButton ?? null);
  });

  if (elements.status !== "ready") {
    return null;
  }
  const { draft, selected, selection } = draw;
  const drawing = draft !== null;
  const vertex = selection?.vertex ?? null;
  const group = selectedGroupOf(messages, selected, drawing, vertex);
  return (
    <PrivatePart<DrawToolbarElement>
      tag={elements.value.draw}
      className={elementHost}
      elementRef={toolbarRef}
      configure={(toolbar) => {
        toolbar.content = content;
        toolbar.mode = draw.mode;
        toolbar.status = draw.status;
        toolbar.measure = draw.measure;
        toolbar.issue = draw.issueMessage;
        toolbar.drawing = drawing;
        toolbar.selected = selected !== null;
        toolbar.vertexSelected = vertex !== null;
        toolbar.canUndo = draw.canUndo;
        toolbar.canRedo = draw.canRedo;
        toolbar.groupKind = group.kind;
        toolbar.groupLabel = group.label;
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
      }}
    />
  );
}
