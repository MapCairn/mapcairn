// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type Bounds,
  DRAW_ISSUE_MESSAGES,
  type DrawIssue,
  type DrawKeyEvent,
  type DrawKind,
  type DrawSelection,
  type DrawShape,
  type DrawState,
  draftOf,
  editHandlesFor,
  formatShapeMeasure,
  type LatLng,
  type MapAdapter,
  type MapClickEvent,
  type MapEditHandle,
  type MapHandleDrag,
  type Message,
  message,
  selectedShape,
  type UnitSystem,
  validateShape,
  type WktAxisOrder,
} from "@mapcairn/core";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLatestRef } from "../../hooks/useLatestRef";
import {
  useClipboard,
  useFileOpener,
  useFileSaver,
  useFormatMessage,
  useMessages,
  useSettings,
  useUrlState,
} from "../../services";
import { useAnnounce } from "../../ui/LiveRegion";
import { createDrawSession, type DrawFeedback } from "./drawSession";

export { DRAW_ANNOUNCE_DELAY_MS, type DrawFeedback } from "./drawSession";

/** Options for {@link useDraw}. */
export interface UseDrawOptions {
  /** The unit system for the readout and the announcements. */
  readonly units: UnitSystem;
  /** Whether the Draw tool is open. Handles, clicks and keys only work then. */
  readonly active: boolean;
  /** Returns the mounted adapter, or null. Read when a position or the map centre is needed. */
  readonly getAdapter: () => MapAdapter | null;
}

/** What {@link useDraw} returns. */
export interface UseDraw {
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
  /** What to do about {@link UseDraw.issue}, or an empty string. */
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
  /** Adds a point at the map centre, or moves the selected vertex there. */
  readonly placeAtCentre: () => void;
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
   * and Move to map centre work on it; any other shape selects as a whole.
   */
  readonly select: (shapeId: string, vertex?: number | null) => void;
  /** Clears the selected shape and vertex. */
  readonly deselect: () => void;
  /** Moves the selection to the next (`1`) or previous (`-1`) vertex of the selected shape. */
  readonly stepVertex: (delta: 1 | -1) => void;
  /** Removes the selected vertex. */
  readonly removeVertex: () => void;
  /** Adds a vertex at the map centre after the selected one. */
  readonly insertAtCentre: () => void;
  /** Removes the selected shape. */
  readonly deleteSelected: () => void;
  /** Removes the shape with this id, whether it is selected or not. */
  readonly deleteShape: (shapeId: string) => void;
  /** Removes every shape. */
  readonly clear: () => void;
  /** Sets the selected circle's radius to its distance from the map centre. */
  readonly setRadiusToCentre: () => void;
  /** Multiplies the selected circle's radius. */
  readonly scaleRadius: (factor: number) => void;
  /** A click or tap on the map. Starts, extends or selects a shape. */
  readonly onMapClick: (event: Pick<MapClickEvent, "latlng" | "point">) => void;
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
   * @returns The box holding the shapes it added, as {@link UseDraw.importFile}
   *   does, or null when it added none or there is no such file.
   */
  readonly rereadImport: (order: WktAxisOrder) => Bounds | null;
}

/** The line for the toolbar: what is drawn or selected, or how many shapes there are. */
function statusText(
  format: (message: Message) => string,
  draft: DrawShape | null,
  selected: DrawShape | null,
  count: number,
): string {
  if (draft) {
    return format(
      message("tools.draw.status.drawing", {
        label: draft.label,
        count: draft.vertices.length,
      }),
    );
  }
  if (selected) {
    return selected.label;
  }
  return format(
    count > 0
      ? message("tools.draw.status.shapes", { count })
      : message("tools.draw.status.empty", {}),
  );
}

/**
 * The state of the Draw tool: the shapes, what is selected, undo, and every
 * way to change them, by pointer and by keyboard.
 *
 * @remarks The shapes and every change to them live in a plain
 *   `createDrawSession` (`drawSession.ts`), which this hook reads with
 *   `useSyncExternalStore`; the pure rules live in core (`drawReducer` and
 *   friends). The hook hands the session the latest catalogue, units, ports
 *   and adapter, and works out what the toolbar shows from them: the line of
 *   status, the measure, the handles and why a shape is not valid.
 *
 *   Shapes belong to the app, not to the toolbar, so they stay on the map when
 *   the tool closes. Nothing is stored, and nothing reaches the address bar:
 *   shapes are read once, from a link that carries them, and written only into
 *   the link {@link UseDraw.copyLink} builds.
 *
 *   Announcements follow the reducer's `lastEvent`, so a drag that moves a
 *   vertex many times is announced once, {@link DRAW_ANNOUNCE_DELAY_MS} after
 *   it settles, and a refusal is announced assertively.
 */
export function useDraw(input: UseDrawOptions): UseDraw {
  const url = useUrlState();
  return useDrawOver(input, () => url.read().shapes);
}

/**
 * {@link useDraw} over the shapes its caller read from the shared link, for a
 * mounted map: its controller reads the link once, and a map with no draw tool
 * loads no shape and says nothing about one. The package's entry point does not
 * export it.
 *
 * @param linkedShapes - Returns the text the link carries, if any. Read once.
 */
export function useDrawOver(
  { units, active, getAdapter }: UseDrawOptions,
  linkedShapes: () => string | undefined,
): UseDraw {
  const announceRef = useLatestRef(useAnnounce());
  const messages = useMessages();
  const messagesRef = useLatestRef(messages);
  const format = useFormatMessage();
  const unitsRef = useLatestRef(units);
  const activeRef = useLatestRef(active);
  const getAdapterRef = useLatestRef(getAdapter);
  const fileSaverRef = useLatestRef(useFileSaver());
  const clipboardRef = useLatestRef(useClipboard());
  const urlRef = useLatestRef(useUrlState());
  const fileOpenerRef = useLatestRef(useFileOpener());
  const { projection } = useSettings().settings;
  const projectionRef = useLatestRef(projection);
  const [session] = useState(() =>
    createDrawSession({
      messages: () => messagesRef.current,
      units: () => unitsRef.current,
      announce: () => announceRef.current,
      active: () => activeRef.current,
      getAdapter: () => getAdapterRef.current(),
      projection: () => projectionRef.current,
      fileSaver: () => fileSaverRef.current,
      clipboard: () => clipboardRef.current,
      url: () => urlRef.current,
      fileOpener: () => fileOpenerRef.current,
      linkedShapes,
    }),
  );
  const { state, hoveredHandle, feedback, importFeedback, wktAxisOrder } =
    useSyncExternalStore(
      session.subscribe,
      session.getSnapshot,
      session.getSnapshot,
    );

  useEffect(() => session.start(), [session]);

  const { shapes, selection } = state;
  const draft = draftOf(state);
  const selected = selectedShape(state);

  const handles = useMemo(
    () => (active ? editHandlesFor(shapes, selection, projection) : []),
    [active, shapes, selection, projection],
  );

  const issue = useMemo(
    () => (selected?.done ? validateShape(selected) : null),
    [selected],
  );

  const focus = draft ?? selected;

  return {
    state,
    shapes,
    mode: state.mode,
    selection,
    draft,
    selected,
    status: statusText(format, draft, selected, shapes.length),
    measure: focus ? formatShapeMeasure(focus, units, messages) : "",
    issue,
    issueMessage: issue ? format(DRAW_ISSUE_MESSAGES[issue]) : "",
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    handles,
    hoveredHandle,
    feedback,
    importFeedback,
    setMode: session.setMode,
    addPoint: session.addPoint,
    placeAtCentre: session.placeAtCentre,
    moveSelectedTo: session.moveSelectedTo,
    nudge: session.nudge,
    undo: session.undo,
    redo: session.redo,
    finish: session.finish,
    cancel: session.cancel,
    discardDraft: session.discardDraft,
    select: session.select,
    deselect: session.deselect,
    stepVertex: session.stepVertex,
    removeVertex: session.removeVertex,
    insertAtCentre: session.insertAtCentre,
    deleteSelected: session.deleteSelected,
    deleteShape: session.deleteShape,
    clear: session.clear,
    setRadiusToCentre: session.setRadiusToCentre,
    scaleRadius: session.scaleRadius,
    onMapClick: session.onMapClick,
    onHandleDrag: session.onHandleDrag,
    onHandleHover: session.onHandleHover,
    keyCommand: session.keyCommand,
    exportGeoJson: session.exportGeoJson,
    exportCsv: session.exportCsv,
    exportWkt: session.exportWkt,
    copyLink: session.copyLink,
    importFile: session.importFile,
    wktAxisOrder,
    setWktAxisOrder: session.setWktAxisOrder,
    rereadImport: session.rereadImport,
  };
}
