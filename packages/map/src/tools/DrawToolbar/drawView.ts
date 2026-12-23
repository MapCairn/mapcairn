// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  Bounds,
  DrawIssue,
  DrawKeyEvent,
  DrawKind,
  DrawSelection,
  DrawShape,
  DrawState,
  LatLng,
  MapClickEvent,
  MapEditHandle,
  MapHandleDrag,
  WktAxisOrder,
} from "@mapcairn/core";
import type { DrawFeedback } from "./drawSession";

export { DRAW_ANNOUNCE_DELAY_MS, type DrawFeedback } from "./drawSession";

/**
 * The state of the Draw tool as the toolbar shows it, and every way to change
 * it, as `createDrawReader` reads it from a `DrawSession`.
 */
export interface DrawView {
  /** The draw state as the reducer holds it: the shapes, the mode, the selection and the undo history. */
  readonly state: DrawState;
  /** Every shape, in the order drawn. The last may be unfinished. */
  readonly shapes: readonly DrawShape[];
  /** The kind of shape the next tap starts: point, line, polygon or circle. */
  readonly mode: DrawKind;
  /** The selected shape and, when there is one, its selected vertex, or null. */
  readonly selection: DrawSelection | null;
  /** The shape being drawn, or null. */
  readonly draft: DrawShape | null;
  /** The selected shape, or null. */
  readonly selected: DrawShape | null;
  /** A line for the toolbar, such as "Polygon 1, 3 points", or "Nothing drawn yet". */
  readonly status: string;
  /** The measures of the shape being drawn or selected, such as "1.2 ha · 480 m". Empty when none. */
  readonly measure: string;
  /** Why the selected shape is not valid after an edit, or null. */
  readonly issue: DrawIssue | null;
  /** What to do about {@link DrawView.issue}, or an empty string. */
  readonly issueMessage: string;
  /** Whether there is a change to revert. */
  readonly canUndo: boolean;
  /** Whether there is an undone change to reapply. */
  readonly canRedo: boolean;
  /** The handles to give the map adapter: those of the selected shape while the tool is open. */
  readonly handles: readonly MapEditHandle[];
  /** The handle a mouse is over, or null. */
  readonly hoveredHandle: string | null;
  /** The outcome of the last export or copy, until the shapes change. */
  readonly feedback: DrawFeedback | null;
  /** What the last import added or why it added nothing, until the shapes change again. */
  readonly importFeedback: DrawFeedback | null;

  /** Chooses the kind of shape the next tap starts. */
  readonly setMode: (kind: DrawKind) => void;
  /** Adds a point, or starts a shape, at a position. */
  readonly addPoint: (at: LatLng) => void;
  /** Adds a point at the map center, or moves the selected vertex there. */
  readonly placeAtCenter: () => void;
  /** Moves the selected vertex to a position. */
  readonly moveSelectedTo: (at: LatLng) => void;
  /** Moves the selected vertex by screen pixels (positive x is right, positive y is down). */
  readonly nudge: (dx: number, dy: number) => void;
  /** Reverts the last change to the shapes. Does nothing when `canUndo` is false. */
  readonly undo: () => void;
  /** Reapplies the last undone change. Does nothing when `canRedo` is false. */
  readonly redo: () => void;
  /** Ends the shape being drawn. */
  readonly finish: () => void;
  /** Drops the shape being drawn. */
  readonly cancel: () => void;
  /** Removes the shape being drawn without a word, when Done closes the tool. */
  readonly discardDraft: () => void;
  /**
   * Selects a shape, and a vertex of it when `vertex` is a number. Without
   * `vertex`, a point or a circle selects its one vertex, so the arrow keys
   * and Move to map center work on it; any other shape selects as a whole.
   */
  readonly select: (shapeId: string, vertex?: number | null) => void;
  /** Clears the selected shape and vertex. */
  readonly deselect: () => void;
  /** Moves the selection to the next (`1`) or previous (`-1`) vertex of the selected shape. */
  readonly stepVertex: (delta: 1 | -1) => void;
  /** Removes the selected vertex. */
  readonly removeVertex: () => void;
  /** Adds a vertex at the map center after the selected one. */
  readonly insertAtCenter: () => void;
  /** Removes the selected shape. */
  readonly deleteSelected: () => void;
  /** Removes the shape with this id, whether it is selected or not. */
  readonly deleteShape: (shapeId: string) => void;
  /** Removes every shape. */
  readonly clear: () => void;
  /** Sets the selected circle's radius to its distance from the map center. */
  readonly setRadiusToCenter: () => void;
  /** Multiplies the selected circle's radius. */
  readonly scaleRadius: (factor: number) => void;
  /** A click or tap on the map. Starts, extends or selects a shape. */
  readonly onMapClick: (
    event: Pick<MapClickEvent, "position" | "point">,
  ) => void;
  /**
   * Selects the finished shape whose outline is at a pixel of the map, tool
   * open or not, and returns whether there was one.
   */
  readonly selectAt: (point: MapClickEvent["point"]) => boolean;
  /** A step of a press on an edit handle, from the adapter. */
  readonly onHandleDrag: (drag: MapHandleDrag) => void;
  /** Records the edit handle a mouse is over, or null when it leaves, so it can be drawn larger. */
  readonly onHandleHover: (id: string | null) => void;
  /** Runs a key press as a draw command. Returns true when it was one, so the caller can stop the key. */
  readonly keyCommand: (event: DrawKeyEvent) => boolean;
  /** Saves the shapes as a GeoJSON file through the file saver, and sets `feedback` to say how it went. */
  readonly exportGeoJson: () => Promise<void>;
  /** Saves the shapes as a CSV file through the file saver, and sets `feedback` to say how it went. */
  readonly exportCsv: () => Promise<void>;
  /** Saves the shapes as a WKT file through the file saver, and sets `feedback` to say how it went. */
  readonly exportWkt: () => Promise<void>;
  /** Copies a link with the shapes in it, built from the current address. */
  readonly copyLink: () => Promise<void>;
  /**
   * Asks the person for a GeoJSON, GPX, KML, CSV or WKT file and adds its shapes as one undo
   * step. Call it straight from a press, so the browser shows the picker.
   * @returns The box holding the shapes it added, for the map to fit, or
   *   null when it added none, including when the host has no file opener.
   */
  readonly importFile: () => Promise<Bounds | null>;
  /** The order of the two numbers in a WKT position that an import reads: longitude first until changed. Kept for the session only. */
  readonly wktAxisOrder: WktAxisOrder;
  /** Chooses the order by hand. An offer to read the last file the other way, and the file it kept, are dropped. */
  readonly setWktAxisOrder: (order: WktAxisOrder) => void;
  /**
   * Reads the file whose import offered {@link DrawFeedback.readAs} again in
   * `order`, and keeps `order` as the WKT axis order.
   * @returns The box holding the shapes it added, as {@link DrawView.importFile}
   *   does, or null when it added none or there is no such file.
   */
  readonly rereadImport: (order: WktAxisOrder) => Bounds | null;
}
