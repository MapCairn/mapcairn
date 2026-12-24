// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LatLng } from "../ports/geometry";
import type { MessageCatalog } from "../ports/messages";
import { distanceMeters } from "./geo";
import {
  MAX_CIRCLE_RADIUS_METERS,
  MAX_DRAWING_SHAPES,
  shapeLabel,
  validateShape,
} from "./shape";
import type { DrawKind, DrawRefusal, DrawSelection, DrawShape } from "./types";

/**
 * How many undo steps are kept. Older ones are dropped.
 *
 * @internal
 */
export const DRAW_HISTORY_LIMIT = 100;

/** The shortest radius a circle can be given by a tap, in meters. */
const MIN_CIRCLE_RADIUS_METERS = 0.5;

/**
 * What the last action did, for the interface to announce. Every action that
 * changes the state or is refused replaces it with a new object.
 *
 * @internal
 */
export type DrawEvent =
  | { readonly type: "mode"; readonly kind: DrawKind }
  | {
      readonly type: "vertex-added";
      readonly shapeId: string;
      readonly count: number;
    }
  | {
      readonly type: "vertex-moved";
      readonly shapeId: string;
      readonly index: number;
    }
  | {
      readonly type: "vertex-inserted";
      readonly shapeId: string;
      readonly index: number;
      readonly count: number;
    }
  | {
      readonly type: "vertex-removed";
      readonly shapeId: string;
      readonly count: number;
    }
  | { readonly type: "finished"; readonly shapeId: string }
  | { readonly type: "discarded"; readonly kind: DrawKind }
  | { readonly type: "rejected"; readonly issue: DrawRefusal }
  | { readonly type: "deleted"; readonly label: string }
  | { readonly type: "cleared"; readonly count: number }
  | {
      readonly type: "selected";
      readonly shapeId: string;
      readonly vertex: number | null;
    }
  | { readonly type: "undone" }
  | { readonly type: "redone" }
  | { readonly type: "loaded"; readonly count: number }
  | { readonly type: "imported" };

/**
 * A shape as it is given to `load`: everything but the generated fields.
 */
export interface DrawShapeInput {
  /** Whether the shape is a point, line, polygon or circle. */
  readonly kind: DrawKind;
  /** The shape's positions, in order. */
  readonly vertices: readonly LatLng[];
  /** A circle's radius in meters. Ignored for other kinds. */
  readonly radiusMeters?: number;
}

/**
 * One undo step: the shapes and the selection as they were.
 *
 * @internal
 */
export interface DrawHistoryEntry {
  /** The shapes as they were. */
  readonly shapes: readonly DrawShape[];
  /** The selection as it was. */
  readonly selection: DrawSelection | null;
}

/**
 * Everything the draw tool knows. Shapes, the selection and the history live
 * in one value, so undo covers every edit, including deleting a shape.
 *
 * @internal
 */
export interface DrawState {
  /** Every shape in the order drawn. At most one, the last, is unfinished. */
  readonly shapes: readonly DrawShape[];
  /** The kind of shape the next tap starts. */
  readonly mode: DrawKind;
  /** The selected shape and vertex, or null. */
  readonly selection: DrawSelection | null;
  /** The undo steps, oldest first. */
  readonly past: readonly DrawHistoryEntry[];
  /** The steps undone, which redo reapplies, most recently undone last. */
  readonly future: readonly DrawHistoryEntry[];
  /**
   * The key of the last coalescing edit. An edit with the same key joins the
   * undo step of the one before, so a drag, or a run of arrow key presses, is
   * one step.
   */
  readonly coalesce: string | null;
  /** The number the next shape's id gets. Never goes back, so ids stay unique after an undo. */
  readonly nextId: number;
  /** How many shapes of each kind have been named, for labels such as "Polygon 2". */
  readonly serials: Readonly<Record<DrawKind, number>>;
  /** What the last action did, for announcements. Null before any action. */
  readonly lastEvent: DrawEvent | null;
}

/**
 * Nothing drawn, line mode, nothing selected.
 *
 * @internal
 */
export const initialDrawState: DrawState = {
  shapes: [],
  mode: "line",
  selection: null,
  past: [],
  future: [],
  coalesce: null,
  nextId: 1,
  serials: { point: 0, line: 0, polygon: 0, circle: 0 },
  lastEvent: null,
};

/**
 * An event that may change the drawing.
 *
 * @internal
 */
export type DrawAction =
  | { readonly type: "setMode"; readonly kind: DrawKind }
  | { readonly type: "addVertex"; readonly at: LatLng }
  | {
      readonly type: "insertVertex";
      readonly shapeId: string;
      /** The new vertex takes this place, so the old one at it moves to the next. */
      readonly index: number;
      readonly at: LatLng;
      /** Lets moves with the same key join this step, so dragging a midpoint is one undo. */
      readonly coalesceKey?: string;
    }
  | {
      readonly type: "moveVertex";
      readonly shapeId: string;
      readonly index: number;
      readonly to: LatLng;
      readonly coalesceKey?: string;
    }
  | {
      readonly type: "removeVertex";
      readonly shapeId: string;
      readonly index: number;
    }
  | {
      readonly type: "setRadius";
      readonly shapeId: string;
      readonly meters: number;
      readonly coalesceKey?: string;
    }
  | { readonly type: "finish" }
  | { readonly type: "cancel" }
  | {
      readonly type: "select";
      readonly shapeId: string;
      readonly vertex?: number | null;
    }
  | { readonly type: "deselect" }
  | { readonly type: "stepVertex"; readonly delta: 1 | -1 }
  | { readonly type: "deleteShape"; readonly shapeId: string }
  | { readonly type: "clear" }
  | { readonly type: "undo" }
  | { readonly type: "redo" }
  | { readonly type: "load"; readonly shapes: readonly DrawShapeInput[] }
  | { readonly type: "import"; readonly shapes: readonly DrawShapeInput[] };

/**
 * The shape that is still being drawn, or null.
 *
 * @internal
 */
export function draftOf(state: DrawState): DrawShape | null {
  const last = state.shapes.at(-1);
  return last && !last.done ? last : null;
}

/**
 * The selected shape, or null.
 *
 * @internal
 */
export function selectedShape(state: DrawState): DrawShape | null {
  const id = state.selection?.shapeId;
  return state.shapes.find((shape) => shape.id === id) ?? null;
}

const SAME_PLACE_DEGREES = 1e-7;

function samePlace(a: LatLng, b: LatLng): boolean {
  return (
    Math.abs(a.lat - b.lat) < SAME_PLACE_DEGREES &&
    Math.abs(a.lng - b.lng) < SAME_PLACE_DEGREES
  );
}

function usable(at: LatLng): boolean {
  return (
    Number.isFinite(at.lat) &&
    Number.isFinite(at.lng) &&
    Math.abs(at.lat) <= 90 &&
    Math.abs(at.lng) <= 180
  );
}

function reject(state: DrawState, issue: DrawRefusal): DrawState {
  return { ...state, lastEvent: { type: "rejected", issue } };
}

/** Applies an edit, putting the state before it on the undo stack unless it coalesces. */
function commit(
  state: DrawState,
  next: Partial<DrawState> & Pick<DrawState, "shapes">,
  coalesceKey: string | null = null,
): DrawState {
  const joins = coalesceKey !== null && state.coalesce === coalesceKey;
  const past = joins
    ? state.past
    : [
        ...state.past,
        { shapes: state.shapes, selection: state.selection },
      ].slice(-DRAW_HISTORY_LIMIT);
  return {
    ...state,
    selection: state.selection,
    ...next,
    past,
    future: [],
    coalesce: coalesceKey,
  };
}

function replaceShape(
  state: DrawState,
  shapeId: string,
  update: (shape: DrawShape) => DrawShape,
): DrawShape[] {
  return state.shapes.map((shape) =>
    shape.id === shapeId ? update(shape) : shape,
  );
}

function findShape(state: DrawState, shapeId: string): DrawShape | undefined {
  return state.shapes.find((shape) => shape.id === shapeId);
}

/**
 * What names a new shape: the catalog in use, or the shipped English when
 * there is none.
 */
type Labeler = Pick<MessageCatalog, "t"> | undefined;

function startShape(state: DrawState, at: LatLng, labels: Labeler): DrawState {
  if (state.shapes.length >= MAX_DRAWING_SHAPES) {
    return reject(state, "drawing-full");
  }
  const kind = state.mode;
  const serial = state.serials[kind] + 1;
  const id = `shape-${state.nextId}`;
  const done = kind === "point";
  const shape: DrawShape = {
    id,
    kind,
    label: shapeLabel(kind, serial, labels),
    vertices: [at],
    done,
  };
  return commit(state, {
    shapes: [...state.shapes, shape],
    selection: { shapeId: id, vertex: null },
    nextId: state.nextId + 1,
    serials: { ...state.serials, [kind]: serial },
    lastEvent: done
      ? { type: "finished", shapeId: id }
      : { type: "vertex-added", shapeId: id, count: 1 },
  });
}

function setCircleRadius(
  state: DrawState,
  draft: DrawShape,
  at: LatLng,
): DrawState {
  const center = draft.vertices[0] as LatLng;
  const radius = distanceMeters(center, at);
  if (radius < MIN_CIRCLE_RADIUS_METERS) {
    return reject(state, "degenerate");
  }
  if (radius > MAX_CIRCLE_RADIUS_METERS) {
    return reject(state, "radius-too-large");
  }
  return commit(state, {
    shapes: replaceShape(state, draft.id, (shape) => ({
      ...shape,
      radiusMeters: radius,
      done: true,
    })),
    selection: { shapeId: draft.id, vertex: null },
    lastEvent: { type: "finished", shapeId: draft.id },
  });
}

function addVertex(state: DrawState, at: LatLng, labels: Labeler): DrawState {
  if (!usable(at)) {
    return state;
  }
  const draft = draftOf(state);
  if (!draft) {
    return startShape(state, at, labels);
  }
  if (draft.kind === "circle") {
    return setCircleRadius(state, draft, at);
  }
  const last = draft.vertices.at(-1);
  if (last && samePlace(last, at)) {
    return state;
  }
  const vertices = [...draft.vertices, at];
  return commit(state, {
    shapes: replaceShape(state, draft.id, (shape) => ({ ...shape, vertices })),
    selection: { shapeId: draft.id, vertex: null },
    lastEvent: {
      type: "vertex-added",
      shapeId: draft.id,
      count: vertices.length,
    },
  });
}

function setMode(state: DrawState, kind: DrawKind): DrawState {
  if (kind === state.mode) {
    return state;
  }
  const draft = draftOf(state);
  if (!draft) {
    return { ...state, mode: kind, lastEvent: { type: "mode", kind } };
  }
  return commit(state, {
    shapes: state.shapes.filter((shape) => shape.id !== draft.id),
    selection: null,
    mode: kind,
    lastEvent: { type: "discarded", kind: draft.kind },
  });
}

function finish(state: DrawState): DrawState {
  const draft = draftOf(state);
  if (!draft) {
    return state;
  }
  const issue = validateShape(draft);
  if (issue) {
    return reject(state, issue);
  }
  return commit(state, {
    shapes: replaceShape(state, draft.id, (shape) => ({
      ...shape,
      done: true,
    })),
    selection: { shapeId: draft.id, vertex: null },
    lastEvent: { type: "finished", shapeId: draft.id },
  });
}

function cancel(state: DrawState): DrawState {
  const draft = draftOf(state);
  if (!draft) {
    return state;
  }
  return commit(state, {
    shapes: state.shapes.filter((shape) => shape.id !== draft.id),
    selection: state.selection?.shapeId === draft.id ? null : state.selection,
    lastEvent: { type: "discarded", kind: draft.kind },
  });
}

function moveVertex(
  state: DrawState,
  action: Extract<DrawAction, { type: "moveVertex" }>,
): DrawState {
  const shape = findShape(state, action.shapeId);
  if (
    !shape ||
    !usable(action.to) ||
    !Number.isInteger(action.index) ||
    action.index < 0 ||
    action.index >= shape.vertices.length
  ) {
    return state;
  }
  return commit(
    state,
    {
      shapes: replaceShape(state, shape.id, (current) => ({
        ...current,
        vertices: current.vertices.map((vertex, at) =>
          at === action.index ? action.to : vertex,
        ),
      })),
      lastEvent: {
        type: "vertex-moved",
        shapeId: shape.id,
        index: action.index,
      },
    },
    action.coalesceKey ?? null,
  );
}

function setRadius(
  state: DrawState,
  action: Extract<DrawAction, { type: "setRadius" }>,
): DrawState {
  const shape = findShape(state, action.shapeId);
  if (shape?.kind !== "circle") {
    return state;
  }
  if (!Number.isFinite(action.meters) || action.meters <= 0) {
    return reject(state, "degenerate");
  }
  if (action.meters > MAX_CIRCLE_RADIUS_METERS) {
    return reject(state, "radius-too-large");
  }
  return commit(
    state,
    {
      shapes: replaceShape(state, shape.id, (current) => ({
        ...current,
        radiusMeters: action.meters,
      })),
      lastEvent: { type: "vertex-moved", shapeId: shape.id, index: 0 },
    },
    action.coalesceKey ?? null,
  );
}

function insertVertex(
  state: DrawState,
  action: Extract<DrawAction, { type: "insertVertex" }>,
): DrawState {
  const shape = findShape(state, action.shapeId);
  if (
    !shape ||
    (shape.kind !== "line" && shape.kind !== "polygon") ||
    !usable(action.at) ||
    !Number.isInteger(action.index) ||
    action.index < 1 ||
    action.index > shape.vertices.length
  ) {
    return state;
  }
  const vertices = [
    ...shape.vertices.slice(0, action.index),
    action.at,
    ...shape.vertices.slice(action.index),
  ];
  return commit(
    state,
    {
      shapes: replaceShape(state, shape.id, (current) => ({
        ...current,
        vertices,
      })),
      selection: { shapeId: shape.id, vertex: action.index },
      lastEvent: {
        type: "vertex-inserted",
        shapeId: shape.id,
        index: action.index,
        count: vertices.length,
      },
    },
    action.coalesceKey ?? null,
  );
}

/** The fewest vertices a shape may keep: nothing while drawing, then what its kind needs. */
function minimumVertices(shape: DrawShape): number {
  if (!shape.done) {
    return 0;
  }
  return shape.kind === "polygon" ? 3 : 2;
}

/**
 * Whether a vertex can be taken from the shape without leaving it with too few.
 *
 * @internal
 */
export function canRemoveVertex(shape: DrawShape): boolean {
  return shape.vertices.length - 1 >= minimumVertices(shape);
}

function removeVertex(
  state: DrawState,
  action: Extract<DrawAction, { type: "removeVertex" }>,
): DrawState {
  const shape = findShape(state, action.shapeId);
  if (
    !shape ||
    (shape.kind !== "line" && shape.kind !== "polygon") ||
    !Number.isInteger(action.index) ||
    action.index < 0 ||
    action.index >= shape.vertices.length
  ) {
    return state;
  }
  if (!canRemoveVertex(shape)) {
    return reject(state, "too-few-vertices");
  }
  const vertices = shape.vertices.filter((_, at) => at !== action.index);
  if (vertices.length === 0) {
    return commit(state, {
      shapes: state.shapes.filter((current) => current.id !== shape.id),
      selection: null,
      lastEvent: { type: "discarded", kind: shape.kind },
    });
  }
  return commit(state, {
    shapes: replaceShape(state, shape.id, (current) => ({
      ...current,
      vertices,
    })),
    selection: {
      shapeId: shape.id,
      vertex: Math.min(action.index, vertices.length - 1),
    },
    lastEvent: {
      type: "vertex-removed",
      shapeId: shape.id,
      count: vertices.length,
    },
  });
}

function select(
  state: DrawState,
  action: Extract<DrawAction, { type: "select" }>,
): DrawState {
  const shape = findShape(state, action.shapeId);
  const vertex = action.vertex ?? null;
  if (
    !shape ||
    (vertex !== null &&
      (!Number.isInteger(vertex) ||
        vertex < 0 ||
        vertex >= shape.vertices.length))
  ) {
    return state;
  }
  return {
    ...state,
    selection: { shapeId: shape.id, vertex },
    coalesce: null,
    lastEvent: { type: "selected", shapeId: shape.id, vertex },
  };
}

/** The vertex a step lands on: the first or last when none is selected, else the neighbor, wrapping. */
function steppedVertex(
  current: number | null,
  delta: 1 | -1,
  count: number,
): number {
  if (current === null) {
    return delta === 1 ? 0 : count - 1;
  }
  return (current + delta + count) % count;
}

function stepVertex(state: DrawState, delta: 1 | -1): DrawState {
  const shape = selectedShape(state);
  if (!shape || shape.vertices.length === 0) {
    return state;
  }
  const count = shape.vertices.length;
  const current = state.selection?.vertex ?? null;
  const next = steppedVertex(current, delta, count);
  return select(state, { type: "select", shapeId: shape.id, vertex: next });
}

function deleteShape(state: DrawState, shapeId: string): DrawState {
  const shape = findShape(state, shapeId);
  if (!shape) {
    return state;
  }
  return commit(state, {
    shapes: state.shapes.filter((current) => current.id !== shapeId),
    selection: state.selection?.shapeId === shapeId ? null : state.selection,
    lastEvent: { type: "deleted", label: shape.label },
  });
}

function clear(state: DrawState): DrawState {
  if (state.shapes.length === 0) {
    return state;
  }
  return commit(state, {
    shapes: [],
    selection: null,
    lastEvent: { type: "cleared", count: state.shapes.length },
  });
}

function undo(state: DrawState): DrawState {
  const previous = state.past.at(-1);
  if (!previous) {
    return state;
  }
  return {
    ...state,
    shapes: previous.shapes,
    selection: previous.selection,
    past: state.past.slice(0, -1),
    future: [
      { shapes: state.shapes, selection: state.selection },
      ...state.future,
    ],
    coalesce: null,
    lastEvent: { type: "undone" },
  };
}

function redo(state: DrawState): DrawState {
  const [next, ...rest] = state.future;
  if (!next) {
    return state;
  }
  return {
    ...state,
    shapes: next.shapes,
    selection: next.selection,
    past: [
      ...state.past,
      { shapes: state.shapes, selection: state.selection },
    ].slice(-DRAW_HISTORY_LIMIT),
    future: rest,
    coalesce: null,
    lastEvent: { type: "redone" },
  };
}

/**
 * Names and finishes the valid shapes among `inputs`, numbering ids from
 * `nextId` and labels from `serials`, and leaves out any that is not valid.
 */
function finishInputs(
  inputs: readonly DrawShapeInput[],
  from: Pick<DrawState, "nextId" | "serials">,
  labels: Labeler,
): Pick<DrawState, "nextId" | "serials"> & { shapes: DrawShape[] } {
  let nextId = from.nextId;
  const serials = { ...from.serials };
  const shapes: DrawShape[] = [];
  for (const input of inputs) {
    const serial = serials[input.kind] + 1;
    const candidate: DrawShape = {
      id: `shape-${nextId}`,
      kind: input.kind,
      label: shapeLabel(input.kind, serial, labels),
      vertices: input.vertices,
      ...(input.radiusMeters === undefined
        ? {}
        : { radiusMeters: input.radiusMeters }),
      done: true,
    };
    if (validateShape(candidate) === null) {
      shapes.push(candidate);
      nextId += 1;
      serials[input.kind] = serial;
    }
  }
  return { shapes, nextId, serials };
}

function load(
  state: DrawState,
  inputs: readonly DrawShapeInput[],
  labels: Labeler,
): DrawState {
  const { shapes, nextId, serials } = finishInputs(
    inputs,
    initialDrawState,
    labels,
  );
  if (shapes.length > MAX_DRAWING_SHAPES) {
    return reject(state, "drawing-full");
  }
  if (shapes.length === 0 && state.shapes.length === 0) {
    return state;
  }
  return {
    ...initialDrawState,
    mode: state.mode,
    shapes,
    nextId,
    serials,
    lastEvent: { type: "loaded", count: shapes.length },
  };
}

/**
 * Adds shapes from a file after the ones drawn, as one undo step. Ids and
 * labels continue from the drawing, so a file never names a shape. A shape
 * still being drawn stays last and stays selected; otherwise the first
 * imported shape is selected.
 */
function importShapes(
  state: DrawState,
  inputs: readonly DrawShapeInput[],
  labels: Labeler,
): DrawState {
  const {
    shapes: added,
    nextId,
    serials,
  } = finishInputs(inputs, state, labels);
  const [first] = added;
  if (!first) {
    return state;
  }
  if (state.shapes.length + added.length > MAX_DRAWING_SHAPES) {
    return reject(state, "drawing-full");
  }
  const draft = draftOf(state);
  const finished = draft ? state.shapes.slice(0, -1) : state.shapes;
  return commit(state, {
    shapes: draft ? [...finished, ...added, draft] : [...finished, ...added],
    selection: draft ? state.selection : { shapeId: first.id, vertex: null },
    nextId,
    serials,
    lastEvent: { type: "imported" },
  });
}

/**
 * Keeps the mode in step with what is selected: when an action moves the
 * selection to a shape of another kind (selecting, importing, undo and redo),
 * the mode becomes that kind, so the switch never reads Line while an area is
 * being edited. A `select` always counts, even of the shape already selected.
 * Choosing a kind while the same shape stays selected is left alone. A shape
 * being drawn owns the mode, so undo that brings one back brings its kind.
 */
function followSelection(
  before: DrawState,
  after: DrawState,
  action: DrawAction,
): DrawState {
  const draft = draftOf(after);
  const moved =
    draft !== null ||
    action.type === "select" ||
    after.selection?.shapeId !== before.selection?.shapeId;
  if (!moved) {
    return after;
  }
  const shape = draft ?? selectedShape(after);
  if (!shape || shape.kind === after.mode) {
    return after;
  }
  return { ...after, mode: shape.kind };
}

function reduceDraw(
  state: DrawState,
  action: DrawAction,
  labels: Labeler,
): DrawState {
  return followSelection(state, applyAction(state, action, labels), action);
}

function applyAction(
  state: DrawState,
  action: DrawAction,
  labels: Labeler,
): DrawState {
  switch (action.type) {
    case "setMode":
      return setMode(state, action.kind);
    case "addVertex":
      return addVertex(state, action.at, labels);
    case "insertVertex":
      return insertVertex(state, action);
    case "moveVertex":
      return moveVertex(state, action);
    case "removeVertex":
      return removeVertex(state, action);
    case "setRadius":
      return setRadius(state, action);
    case "finish":
      return finish(state);
    case "cancel":
      return cancel(state);
    case "select":
      return select(state, action);
    case "deselect":
      return state.selection
        ? { ...state, selection: null, coalesce: null }
        : state;
    case "stepVertex":
      return stepVertex(state, action.delta);
    case "deleteShape":
      return deleteShape(state, action.shapeId);
    case "clear":
      return clear(state);
    case "undo":
      return undo(state);
    case "redo":
      return redo(state);
    case "load":
      return load(state, action.shapes, labels);
    case "import":
      return importShapes(state, action.shapes, labels);
  }
}

/**
 * Builds a drawing reducer that names the shapes it creates with `labels`
 * (the shipped English when none is given): pass a catalog so a new shape is
 * called "Veelhoek 1" rather than "Polygon 1". Pure, as {@link drawReducer}.
 *
 * @internal
 */
export function createDrawReducer(
  labels?: Pick<MessageCatalog, "t">,
): (state: DrawState, action: DrawAction) => DrawState {
  return (state, action) => reduceDraw(state, action, labels);
}

/**
 * Applies an action to the drawing. Pure: an action that changes nothing
 * returns the same state object, so a caller can tell nothing changed by comparing references. Shapes are
 * named in English; see {@link createDrawReducer} for another language.
 *
 * @remarks Every edit goes on the undo stack as the shapes and selection
 *   before it (at most {@link DRAW_HISTORY_LIMIT} steps), except an edit that
 *   passes the same `coalesceKey` as the one just before it, which joins that
 *   step. Selecting, stepping and changing mode with nothing drawn are not
 *   edits. A refused action leaves the shapes alone and sets a `rejected`
 *   event naming why.
 *
 * @internal
 */
export const drawReducer: (state: DrawState, action: DrawAction) => DrawState =
  createDrawReducer();

/**
 * What Escape does next, one level at a time: leave a selected vertex, then
 * cancel a shape being drawn, then drop the selection. Null when nothing is
 * left to dismiss, so the caller can close the tool.
 *
 * @internal
 */
export function escapeAction(state: DrawState): DrawAction | null {
  const selection = state.selection;
  if (selection && selection.vertex !== null) {
    return { type: "select", shapeId: selection.shapeId };
  }
  if (draftOf(state)) {
    return { type: "cancel" };
  }
  return selection ? { type: "deselect" } : null;
}
