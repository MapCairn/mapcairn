// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type DrawKind,
  type DrawShape,
  formatMessage,
  hintFor,
  type MessageCatalogue,
} from "@mapcairn/core";

/** One choice of the shape switch. */
export interface DrawModeContent {
  /** The kind of shape a person chooses. */
  readonly value: DrawKind;
  /** The visible text, which names the choice. */
  readonly label: string;
}

/** Every word the draw toolbar says that does not depend on the shapes. */
export interface DrawToolbarContent {
  /** The name of the landmark the toolbar sits in. */
  readonly landmarkName: string;
  /** The name of the toolbar. */
  readonly label: string;
  /** The name of the shape switch. */
  readonly shapeToDraw: string;
  /** Line, Area, Circle, then Point. */
  readonly modes: readonly DrawModeContent[];
  /** The name of the button that adds a point at the map centre. */
  readonly addPoint: string;
  /** The name of that button while a point is selected, when it moves the point. */
  readonly movePoint: string;
  /** The words on the add point button, which its name holds. */
  readonly addPointLabel: string;
  /** The words on that button while a point is selected, which its name holds. */
  readonly movePointLabel: string;
  /** The words on the button that opens the list of shapes, which its name holds. */
  readonly shapesLabel: string;
  /** The name of the undo button. */
  readonly undo: string;
  /** Why Undo does nothing: there is no change to undo. */
  readonly nothingToUndo: string;
  /** The name of the redo button. */
  readonly redo: string;
  /** Why Redo does nothing: there is no undone change to reapply. */
  readonly nothingToRedo: string;
  /** The name of the remove button while a shape is being drawn. */
  readonly cancelShape: string;
  /** The name of the remove button otherwise. */
  readonly deleteShape: string;
  /** Why Delete shape does nothing: no shape is selected. */
  readonly selectShapeFirst: string;
  /** The name of the button that opens the list of shapes. */
  readonly shapesAndExport: string;
  /** The text of the primary button while a shape is being drawn. */
  readonly finish: string;
  /** The text of the primary button otherwise. */
  readonly done: string;
  /** The name of the button that selects the previous point. */
  readonly previousPoint: string;
  /** The name of the button that selects the next point. */
  readonly nextPoint: string;
  /** The name of the button that adds a point after the selected one. */
  readonly insertPoint: string;
  /** The words on that button, which its name holds. */
  readonly insertPointLabel: string;
  /** Why the point buttons do nothing while no point is selected. */
  readonly selectPointFirst: string;
  /** Why Remove point does nothing when the shape has the fewest points it can keep. */
  readonly atFewestPoints: string;
  /** The name of the button that removes the selected point. */
  readonly removePoint: string;
  /** The words on that button, which its name holds. */
  readonly removePointLabel: string;
  /** The name of the button that shrinks a circle. */
  readonly smallerRadius: string;
  /** The words on that button, which its name holds. */
  readonly smallerRadiusLabel: string;
  /** The name of the button that grows a circle. */
  readonly largerRadius: string;
  /** The words on that button, which its name holds. */
  readonly largerRadiusLabel: string;
  /** The name of the button that sets a circle's radius to the map centre. */
  readonly radiusToCentre: string;
  /** The words on that button, which its name holds. */
  readonly radiusToCentreLabel: string;
  /** The instruction line for each kind of shape to draw. */
  readonly hints: Readonly<Record<DrawKind, string>>;
  /** The instruction line while a shape is selected. */
  readonly selectedHint: string;
}

const KINDS: readonly DrawKind[] = ["line", "polygon", "circle", "point"];

/**
 * What the draw toolbar says, looked up in the catalogue key by key, so the
 * element it is drawn by holds no copy and calls no catalogue. The landmark's
 * name comes from the caller because it depends on the map's label. The hint of
 * every kind is looked up here, so a change of kind needs no catalogue.
 */
export function drawToolbarContent(
  messages: MessageCatalogue,
  landmarkName: string,
): DrawToolbarContent {
  const { t } = messages;
  return {
    landmarkName,
    label: t("tools.draw.toolbar", {}),
    shapeToDraw: t("tools.draw.shapeToDraw", {}),
    modes: KINDS.map((value) => ({
      value,
      label: t(`tools.draw.mode.${value}`, {}),
    })),
    addPoint: t("tools.addPointAtCentre", {}),
    movePoint: t("tools.draw.movePoint", {}),
    addPointLabel: t("tools.draw.addPointLabel", {}),
    movePointLabel: t("tools.draw.movePointLabel", {}),
    shapesLabel: t("tools.draw.shapesLabel", {}),
    undo: t("tools.draw.undo", {}),
    nothingToUndo: t("tools.draw.nothingToUndo", {}),
    redo: t("tools.draw.redo", {}),
    nothingToRedo: t("tools.draw.nothingToRedo", {}),
    cancelShape: t("tools.draw.cancelShape", {}),
    deleteShape: t("tools.draw.deleteShape", {}),
    selectShapeFirst: t("tools.draw.selectShapeFirst", {}),
    shapesAndExport: t("tools.draw.shapesAndExport", {}),
    finish: t("tools.draw.finish", {}),
    done: t("tools.done", {}),
    previousPoint: t("tools.draw.previousPoint", {}),
    nextPoint: t("tools.draw.nextPoint", {}),
    insertPoint: t("tools.draw.insertPoint", {}),
    insertPointLabel: t("tools.draw.insertPointLabel", {}),
    selectPointFirst: t("tools.draw.selectPointFirst", {}),
    atFewestPoints: t("tools.draw.atFewestPoints", {}),
    removePoint: t("tools.draw.removePoint", {}),
    removePointLabel: t("tools.draw.removePointLabel", {}),
    smallerRadius: t("tools.draw.smallerRadius", {}),
    smallerRadiusLabel: t("tools.draw.smallerRadiusLabel", {}),
    largerRadius: t("tools.draw.largerRadius", {}),
    largerRadiusLabel: t("tools.draw.largerRadiusLabel", {}),
    radiusToCentre: t("tools.draw.radiusToCentre", {}),
    radiusToCentreLabel: t("tools.draw.radiusToCentreLabel", {}),
    hints: {
      point: formatMessage(messages, hintFor("point")),
      line: formatMessage(messages, hintFor("line")),
      polygon: formatMessage(messages, hintFor("polygon")),
      circle: formatMessage(messages, hintFor("circle")),
    },
    selectedHint: t("tools.draw.selectedHint", {}),
  };
}

/** What the selected shape's group of controls is for. */
export type DrawGroupKind = "none" | "path" | "circle";

/** The selected shape's group of controls: which, and its name. */
export interface DrawGroupView {
  /** `path` steps between points, `circle` sets the radius, `none` draws no group. */
  readonly kind: DrawGroupKind;
  /** The group's name, such as "3 points" or "Point 2 of 3". Empty for `none`. */
  readonly label: string;
  /** Which point is selected, such as "Point 2 of 3", for the line above the buttons. Empty when none is, and for a circle. */
  readonly caption: string;
}

/**
 * The group's name: which point is selected, else how many points a path has,
 * or what a circle's buttons change. The shape's own name is left out because
 * the status line above already says it.
 */
export function selectedGroupLabel(
  messages: MessageCatalogue,
  shape: DrawShape,
  vertex: number | null,
): string {
  if (shape.kind !== "line" && shape.kind !== "polygon") {
    return messages.t("tools.draw.circleGroup", {});
  }
  const total = shape.vertices.length;
  return vertex === null
    ? messages.plural("tools.draw.selectedPoints", { count: total })
    : messages.t("tools.draw.pointOf", { index: vertex + 1, total });
}

const NO_GROUP: DrawGroupView = { kind: "none", label: "", caption: "" };

/** Which point is selected, such as "Point 2 of 3", or an empty string when none is or the shape is not a path. */
function pointCaption(
  messages: MessageCatalogue,
  shape: DrawShape,
  vertex: number | null,
): string {
  if (vertex === null || (shape.kind !== "line" && shape.kind !== "polygon")) {
    return "";
  }
  return messages.t("tools.draw.pointOf", {
    index: vertex + 1,
    total: shape.vertices.length,
  });
}

/**
 * The group of controls for the selected shape, if it has one: a line or a
 * polygon that is finished, or a circle. A point has none, and nothing is
 * grouped while a shape is being drawn.
 */
export function selectedGroupOf(
  messages: MessageCatalogue,
  selected: DrawShape | null,
  drawing: boolean,
  vertex: number | null,
): DrawGroupView {
  if (selected === null || drawing || selected.kind === "point") {
    return NO_GROUP;
  }
  return {
    kind: selected.kind === "circle" ? "circle" : "path",
    label: selectedGroupLabel(messages, selected, vertex),
    caption: pointCaption(messages, selected, vertex),
  };
}
