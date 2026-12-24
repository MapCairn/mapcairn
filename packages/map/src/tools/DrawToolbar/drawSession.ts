// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceDrawEvent,
  type Bounds,
  type ClipboardWriter,
  createDrawReducer,
  type DrawAction,
  type DrawKeyEvent,
  type DrawKind,
  type DrawShape,
  type DrawState,
  decodeShapes,
  describeAxisSuggestion,
  describeShapeImport,
  distanceMeters,
  draftOf,
  drawKeyCommand,
  editHandlesFor,
  encodeShapes,
  exportableShapes,
  FileOpenError,
  type FileOpener,
  type FileSaver,
  formatMessage,
  initialDrawState,
  type LatLng,
  MAX_DRAWING_SHAPES,
  MAX_IMPORT_BYTES,
  MAX_SHARE_SHAPES,
  type MapAdapter,
  type MapClickEvent,
  type MapHandleDrag,
  type MapProjection,
  type Message,
  type MessageCatalog,
  message,
  type ParsedHandleId,
  parseHandleId,
  parseShapeFile,
  pickShape,
  SHAPE_FILE_TYPES,
  selectedShape,
  shapeInputBounds,
  shapesToCsv,
  shapesToGeoJsonText,
  shapesToWkt,
  suggestWktAxisOrder,
  type UnitSystem,
  type UrlState,
  type UrlStateValue,
  unsharableShapes,
  validateShape,
  type WktAxisOrder,
} from "@mapcairn/core";
import { overlayPlacement } from "../../host/overlays/geometry";
import {
  createAbortable,
  createSessionStore,
} from "../../session/sessionPlumbing";
import type { Announce } from "../../ui/LiveRegion";

/**
 * How long a moved vertex must stay still before the new measure is announced, in milliseconds.
 *
 * @internal
 */
export const DRAW_ANNOUNCE_DELAY_MS = 800;

/** How near, in CSS pixels, a tap must be to a shape's edge, line or point to select it. */
const SHAPE_PICK_TOLERANCE_PX = 12;

/** The name of the GeoJSON file. */
const GEOJSON_FILENAME = "mapcairn-shapes.geojson";

/** The name of the CSV file. */
const CSV_FILENAME = "mapcairn-shapes.csv";

/** The name of the WKT file. */
const WKT_FILENAME = "mapcairn-shapes.wkt";

/** What to say when no file could be opened. A canceled picker says nothing. */
const FILE_OPEN_MESSAGES: Readonly<
  Record<Exclude<FileOpenError["kind"], "canceled">, Message>
> = {
  "too-large": describeShapeImport({ ok: false, kind: "too-large" }),
  unreadable: message("tools.draw.file.unreadable", {}),
  unsupported: message("tools.draw.file.unsupported", {}),
};

/** Added to an import's result when the shapes are more than a link can carry. */
const LINK_LIMIT_NOTE = message("tools.draw.linkLimitNote", {
  max: MAX_SHARE_SHAPES,
});

/** The outcome of an export or a copy, shown beside the buttons and announced. */
export interface DrawFeedback {
  /** Whether the outcome is a success or an error. */
  readonly kind: "success" | "error";
  /** The message shown beside the buttons and announced. */
  readonly text: string;
  /**
   * Set on an import that read nothing because the file fits only this
   * other WKT axis order: the order that {@link DrawSession.rereadImport} reads
   * the same file in.
   */
  readonly readAs?: WktAxisOrder;
}

/** What a draw session holds. Replaced, never changed, so a change can be seen by identity. */
export interface DrawSessionSnapshot {
  /** The draw state as the reducer holds it: the shapes, the mode, the selection and the undo history. */
  readonly state: DrawState;
  /** The handle a mouse is over, or null. */
  readonly hoveredHandle: string | null;
  /** The outcome of the last export or copy, until the shapes change. */
  readonly feedback: DrawFeedback | null;
  /** What the last import added or why it added nothing, until the shapes change again. */
  readonly importFeedback: DrawFeedback | null;
  /** The order of the two numbers in a WKT position that an import reads: longitude first until changed. */
  readonly wktAxisOrder: WktAxisOrder;
}

/**
 * What a draw session reads each time it needs it, so a caller can hand over
 * the latest value (the catalog, the units, the announcer, a port) without
 * rebuilding the session.
 */
export interface DrawSessionInputs {
  /** The catalog that names new shapes and words what the session reports. */
  readonly messages: () => MessageCatalog;
  /** The unit system for the announcements. */
  readonly units: () => UnitSystem;
  /** Speaks a message through the app-wide announcer. */
  readonly announce: () => Announce;
  /** Whether the Draw tool is open. Clicks and keys only work then. */
  readonly active: () => boolean;
  /** The mounted adapter, or null. Read when a position or the map center is needed. */
  readonly getAdapter: () => MapAdapter | null;
  /** The projection the map is drawn in, for midpoints and for picking a shape. */
  readonly projection: () => MapProjection;
  /** Offers an export as a download. */
  readonly fileSaver: () => FileSaver;
  /** Holds the copied link. */
  readonly clipboard: () => ClipboardWriter;
  /** Builds the address of a copied link. */
  readonly url: () => UrlState;
  /** Asks the person for a file, or undefined when the host has no way to. */
  readonly fileOpener: () => FileOpener | undefined;
  /** The text a shared link carries for the shapes, if any. Read once, when the session is made. */
  readonly linkedShapes: () => string | undefined;
  /** The view, basemap and layers the map has now, for a copied link. */
  readonly linkState: () => UrlStateValue;
}

/** The shapes of a drawing that can be observed, and every action that changes it. */
export interface DrawSession {
  /** The current snapshot; the same object until something changes. */
  readonly getSnapshot: () => DrawSessionSnapshot;
  /** Calls `listener` after each change. Returns how to stop. */
  readonly subscribe: (listener: () => void) => () => void;
  /**
   * Begins announcing what changes, and speaks the event the session was made
   * with (shapes loaded from a link) if it has not been spoken. Returns how to
   * stop: it drops an announcement still waiting and aborts a file picker that
   * is open. A session can be started again after it was stopped.
   */
  readonly start: () => () => void;
  /** Chooses the kind of shape the next tap starts. */
  readonly setMode: (kind: DrawKind) => void;
  /**
   * Shows `points` as one unfinished line or outline, for a page that asks the
   * map to measure them. The unfinished shape an earlier call made is replaced,
   * and one of the person's own is finished first when it is valid and dropped
   * when it is not; a finished shape stays. A position in the same place as the
   * one before is merged, and a refusal (a full drawing) leaves no shape from
   * the call.
   */
  readonly showPoints: (
    kind: "line" | "polygon",
    points: readonly LatLng[],
  ) => void;
  /** Adds a point, or starts a shape, at a position. */
  readonly addPoint: (at: LatLng) => void;
  /** Adds a point at the map center, or moves the selected vertex there. */
  readonly placeAtCenter: () => void;
  /** Moves the selected vertex to a position. */
  readonly moveSelectedTo: (at: LatLng) => void;
  /** Moves the selected vertex by screen pixels (positive x is right, positive y is down). */
  readonly nudge: (dx: number, dy: number) => void;
  /** Reverts the last change to the shapes. */
  readonly undo: () => void;
  /** Reapplies the last undone change. */
  readonly redo: () => void;
  /** Ends the shape being drawn. */
  readonly finish: () => void;
  /** Drops the shape being drawn. */
  readonly cancel: () => void;
  /** Removes the shape being drawn without a word, when Done closes the tool. */
  readonly discardDraft: () => void;
  /**
   * Selects a shape, and a vertex of it when `vertex` is a number. Without
   * `vertex`, a point or a circle selects its one vertex; any other shape
   * selects as a whole.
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
   * Selects the finished shape whose outline is at a pixel, even while the tool
   * is closed, and returns whether there was one. A shape being drawn is never
   * picked.
   */
  readonly selectAt: (point: MapClickEvent["point"]) => boolean;
  /** A step of a press on an edit handle, from the adapter. */
  readonly onHandleDrag: (drag: MapHandleDrag) => void;
  /** Records the edit handle a mouse is over, or null when it leaves. */
  readonly onHandleHover: (id: string | null) => void;
  /** Runs a key press as a draw command. Returns true when it was one, so the caller can stop the key. */
  readonly keyCommand: (event: DrawKeyEvent) => boolean;
  /** Saves the shapes as a GeoJSON file and sets `feedback` to say how it went. */
  readonly exportGeoJson: () => Promise<void>;
  /** Saves the shapes as a CSV file and sets `feedback` to say how it went. */
  readonly exportCsv: () => Promise<void>;
  /** Saves the shapes as a WKT file and sets `feedback` to say how it went. */
  readonly exportWkt: () => Promise<void>;
  /** Copies a link with the shapes in it, built from the current address. */
  readonly copyLink: () => Promise<void>;
  /**
   * Asks the person for a file and adds its shapes as one undo step. Call it
   * straight from a press, so the browser shows the picker.
   * @returns The box holding the shapes it added, or null when it added none,
   *   including when there is no file opener.
   */
  readonly importFile: () => Promise<Bounds | null>;
  /** Chooses the WKT axis order by hand. An offer to read the last file the other way, and the file it kept, are dropped. */
  readonly setWktAxisOrder: (order: WktAxisOrder) => void;
  /**
   * Reads the file whose import offered {@link DrawFeedback.readAs} again in
   * `order`, and keeps `order` as the WKT axis order.
   * @returns The box holding the shapes it added, or null when it added none
   *   or there is no such file.
   */
  readonly rereadImport: (order: WktAxisOrder) => Bounds | null;
}

/** A press on a handle: which handle it began on and which vertex it moves now. */
interface HandlePress {
  readonly shapeId: string;
  kind: "vertex" | "midpoint" | "radius";
  index: number;
  readonly key: string;
}

type Reducer = (state: DrawState, action: DrawAction) => DrawState;

/** What pressing a handle selects: a vertex, or the shape for a radius handle. A midpoint selects nothing until it is used. */
function pressAction(parsed: ParsedHandleId): DrawAction | null {
  if (parsed.kind === "midpoint") {
    return null;
  }
  return {
    type: "select",
    shapeId: parsed.shapeId,
    vertex: parsed.kind === "vertex" ? parsed.index : null,
  };
}

/** A tap on a midpoint adds a vertex there; a tap on anything else is already handled by the press. */
function tapAction(
  current: HandlePress,
  drag: MapHandleDrag,
  state: DrawState,
  projection: MapProjection,
): DrawAction | null {
  if (drag.moved || current.kind !== "midpoint") {
    return null;
  }
  const handle = editHandlesFor(state.shapes, state.selection, projection).find(
    (candidate) => candidate.id === drag.id,
  );
  return handle
    ? {
        type: "insertVertex",
        shapeId: current.shapeId,
        index: current.index,
        at: handle.position,
      }
    : null;
}

/**
 * What a drag step does. A midpoint becomes a new vertex under the pointer,
 * which the rest of the drag then moves, so one drag is one undo step.
 */
function moveAction(
  current: HandlePress,
  drag: MapHandleDrag,
  state: DrawState,
): DrawAction | null {
  if (current.kind === "midpoint") {
    current.kind = "vertex";
    return {
      type: "insertVertex",
      shapeId: current.shapeId,
      index: current.index,
      at: drag.position,
      coalesceKey: current.key,
    };
  }
  if (current.kind === "vertex") {
    return {
      type: "moveVertex",
      shapeId: current.shapeId,
      index: current.index,
      to: drag.position,
      coalesceKey: current.key,
    };
  }
  const middle = state.shapes.find(
    (candidate) => candidate.id === current.shapeId,
  )?.vertices[0];
  return middle
    ? {
        type: "setRadius",
        shapeId: current.shapeId,
        meters: distanceMeters(middle, drag.position),
        coalesceKey: current.key,
      }
    : null;
}

/** The state a drawing starts in: empty, or holding the shapes a link carried. */
function initialState(encoded: string | undefined, reduce: Reducer): DrawState {
  const shapes = encoded ? decodeShapes(encoded) : null;
  return shapes
    ? reduce(initialDrawState, { type: "load", shapes })
    : initialDrawState;
}

/**
 * The shapes of one drawing and every way to change them: the mode, the
 * selection, undo, the pointer and keyboard commands, export, a link that
 * carries the shapes and import, with each change announced. Nothing is
 * stored, and nothing reaches the address bar: shapes are read once, from a
 * link that carries them, and written only into the link `copyLink` builds.
 *
 * @remarks The pure rules live in core (`createDrawReducer` and friends). The
 *   session adds what needs the map and the ports: the map center and
 *   projection for "at map center", nudges and shape picking, the announcer,
 *   the file saver and opener, the clipboard and the address.
 *
 *   Announcements follow the reducer's `lastEvent` once the session has been
 *   started: a drag that moves a vertex many times is announced once,
 *   {@link DRAW_ANNOUNCE_DELAY_MS} after it settles, and a refusal is
 *   announced assertively. What was exported or copied no longer describes the
 *   shapes once they change, and an import's result lasts only through the
 *   change it made. Nothing here reads the DOM, and nothing runs when
 *   the session is made, so a session that is made and dropped leaves nothing behind.
 */
export function createDrawSession(inputs: DrawSessionInputs): DrawSession {
  let reducer: { messages: MessageCatalog; reduce: Reducer } | null = null;
  let running = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let spoken: DrawState["lastEvent"] = null;
  const importRequest = createAbortable();
  let offeredText: string | null = null;
  let press: HandlePress | null = null;
  let pressCount = 0;
  /** The id of the unfinished shape the last `showPoints` made, which the next call replaces. */
  let shown: string | null = null;

  function reduce(state: DrawState, action: DrawAction): DrawState {
    const messages = inputs.messages();
    if (reducer?.messages !== messages) {
      reducer = { messages, reduce: createDrawReducer(messages) };
    }
    return reducer.reduce(state, action);
  }

  const { getSnapshot, subscribe, show } =
    createSessionStore<DrawSessionSnapshot>({
      state: initialState(inputs.linkedShapes(), reduce),
      hoveredHandle: null,
      feedback: null,
      importFeedback: null,
      wktAxisOrder: "lng-lat",
    });

  function cancelAnnouncement(): void {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  /** Speaks the state's last event, after a pause for a moved vertex, replacing one still waiting. */
  function announceLastEvent(): void {
    cancelAnnouncement();
    if (!running) {
      return;
    }
    const { lastEvent, shapes } = getSnapshot().state;
    const text = announceDrawEvent(lastEvent, shapes, inputs.units());
    if (!text) {
      return;
    }
    const delay =
      lastEvent?.type === "vertex-moved" ? DRAW_ANNOUNCE_DELAY_MS : 0;
    const priority = lastEvent?.type === "rejected" ? "assertive" : "polite";
    timer = setTimeout(() => {
      timer = null;
      spoken = lastEvent;
      inputs.announce()(text, { priority });
    }, delay);
  }

  function dispatch(action: DrawAction): void {
    const before = getSnapshot().state;
    const state = reduce(before, action);
    if (state === before) {
      return;
    }
    if (state.shapes === before.shapes) {
      show({ ...getSnapshot(), state });
    } else {
      offeredText = null;
      show({ ...getSnapshot(), state, feedback: null, importFeedback: null });
    }
    if (state.lastEvent !== before.lastEvent) {
      announceLastEvent();
    }
  }

  function say(said: Message, kind: DrawFeedback["kind"]): void {
    inputs.announce()(said, {
      priority: kind === "error" ? "assertive" : "polite",
    });
  }

  function report(kind: DrawFeedback["kind"], said: Message): void {
    show({
      ...getSnapshot(),
      feedback: { kind, text: formatMessage(inputs.messages(), said) },
    });
    say(said, kind);
  }

  function reportImport(
    kind: DrawFeedback["kind"],
    said: Message,
    readAs?: WktAxisOrder,
  ): void {
    show({
      ...getSnapshot(),
      importFeedback: {
        kind,
        text: formatMessage(inputs.messages(), said),
        ...(readAs ? { readAs } : {}),
      },
    });
    say(said, kind);
  }

  function center(): LatLng | null {
    return inputs.getAdapter()?.getView().center ?? null;
  }

  function select(shapeId: string, vertex?: number | null): void {
    const shape = getSnapshot().state.shapes.find(
      (candidate) => candidate.id === shapeId,
    );
    // A point or a circle has one vertex that matters: its center.
    const single = shape?.kind === "point" || shape?.kind === "circle";
    const centerVertex = single ? 0 : null;
    dispatch({
      type: "select",
      shapeId,
      vertex: vertex === undefined ? centerVertex : vertex,
    });
  }

  function moveSelectedTo(at: LatLng): void {
    const current = getSnapshot().state.selection;
    if (current && current.vertex !== null) {
      dispatch({
        type: "moveVertex",
        shapeId: current.shapeId,
        index: current.vertex,
        to: at,
      });
    }
  }

  function addPoint(at: LatLng): void {
    dispatch({ type: "addVertex", at });
  }

  /** Finishes the person's own valid unfinished shape, drops one that is not valid, and drops the one a call made. */
  function settleDraft(): void {
    const draft = draftOf(getSnapshot().state);
    if (draft === null) {
      return;
    }
    const keep = draft.id !== shown && validateShape(draft) === null;
    dispatch({ type: keep ? "finish" : "cancel" });
  }

  function showPoints(
    kind: "line" | "polygon",
    points: readonly LatLng[],
  ): void {
    settleDraft();
    dispatch({ type: "setMode", kind });
    for (const at of points) {
      const before = getSnapshot().state.lastEvent;
      dispatch({ type: "addVertex", at });
      const { lastEvent } = getSnapshot().state;
      if (lastEvent !== before && lastEvent?.type === "rejected") {
        break;
      }
    }
    shown = draftOf(getSnapshot().state)?.id ?? null;
  }

  function placeAtCenter(): void {
    const at = center();
    if (!at) {
      return;
    }
    if (getSnapshot().state.selection?.vertex != null) {
      moveSelectedTo(at);
    } else {
      addPoint(at);
    }
  }

  function nudge(dx: number, dy: number): void {
    const adapter = inputs.getAdapter();
    const current = getSnapshot().state;
    const shape = selectedShape(current);
    const vertex = current.selection?.vertex ?? null;
    const from = shape && vertex !== null ? shape.vertices[vertex] : undefined;
    if (!adapter || !shape || vertex === null || !from) {
      return;
    }
    const point = adapter.project(from);
    dispatch({
      type: "moveVertex",
      shapeId: shape.id,
      index: vertex,
      to: adapter.unproject({ x: point.x + dx, y: point.y + dy }),
      coalesceKey: `nudge:${shape.id}:${vertex}`,
    });
  }

  function setRadius(meters: number, key?: string): void {
    const shape = selectedShape(getSnapshot().state);
    if (shape?.kind === "circle") {
      dispatch({
        type: "setRadius",
        shapeId: shape.id,
        meters,
        ...(key === undefined ? {} : { coalesceKey: key }),
      });
    }
  }

  function selectAt(point: MapClickEvent["point"]): boolean {
    const adapter = inputs.getAdapter();
    const current = getSnapshot().state;
    if (!adapter || draftOf(current)) {
      return false;
    }
    const hit = pickShape(
      current.shapes,
      point,
      overlayPlacement(adapter, adapter.getView(), inputs.projection()),
      SHAPE_PICK_TOLERANCE_PX,
      false,
    );
    if (hit === null) {
      return false;
    }
    select(hit);
    return true;
  }

  function onMapClick(event: Pick<MapClickEvent, "position" | "point">): void {
    if (!inputs.active()) {
      return;
    }
    if (!selectAt(event.point)) {
      dispatch({ type: "addVertex", at: event.position });
    }
  }

  function onHandleDrag(drag: MapHandleDrag): void {
    if (drag.phase === "start") {
      const parsed = parseHandleId(drag.id);
      press = parsed
        ? {
            shapeId: parsed.shapeId,
            kind: parsed.kind,
            index: parsed.index,
            key: `drag:${++pressCount}`,
          }
        : null;
      const action = parsed ? pressAction(parsed) : null;
      if (action) {
        dispatch(action);
      }
      return;
    }
    const current = press;
    if (!current) {
      return;
    }
    if (drag.phase === "end") {
      press = null;
    }
    const action =
      drag.phase === "end"
        ? tapAction(current, drag, getSnapshot().state, inputs.projection())
        : moveAction(current, drag, getSnapshot().state);
    if (action) {
      dispatch(action);
    }
  }

  function keyCommand(event: DrawKeyEvent): boolean {
    if (!inputs.active()) {
      return false;
    }
    const command = drawKeyCommand(getSnapshot().state, event);
    if (!command) {
      return false;
    }
    if (command.type === "dispatch") {
      dispatch(command.action);
    } else if (command.type === "nudge") {
      nudge(command.dx, command.dy);
    } else {
      placeAtCenter();
    }
    return true;
  }

  async function exportFile(
    filename: string,
    mimeType: string,
    build: (shapes: readonly DrawShape[]) => string,
  ): Promise<void> {
    const ready = exportableShapes(getSnapshot().state.shapes);
    if (ready.length === 0) {
      report("error", message("tools.draw.nothingToExport", {}));
      return;
    }
    const result = await inputs.fileSaver().save({
      filename,
      mimeType,
      content: build(ready),
    });
    if (result.ok) {
      report(
        "success",
        message("tools.draw.saved", { count: ready.length, filename }),
      );
    } else {
      report("error", message("tools.draw.saveFailed", {}));
    }
  }

  async function copyLink(): Promise<void> {
    const current = getSnapshot().state.shapes;
    const encoded = encodeShapes(current);
    const leftOut = unsharableShapes(current).length;
    if (encoded === null) {
      report("error", message("tools.draw.tooManyToShare", {}));
      return;
    }
    if (encoded === "") {
      report(
        "error",
        leftOut === 0
          ? message("tools.draw.nothingToShare", {})
          : message("tools.draw.nothingToCopy", { count: leftOut }),
      );
      return;
    }
    // From the map, not the address, which holds nothing until the map moves.
    const link = inputs.url().link({ ...inputs.linkState(), shapes: encoded });
    const result = await inputs.clipboard().writeText(link);
    if (!result.ok) {
      report("error", message("tools.draw.linkCopyFailed", {}));
      return;
    }
    report(
      "success",
      leftOut === 0
        ? message("tools.draw.linkCopied", {})
        : message("tools.draw.linkCopiedLeftOut", { count: leftOut }),
    );
  }

  /** Adds what the text holds, read in `order`, or says why not; the box of the shapes it added. */
  function importText(text: string, order: WktAxisOrder): Bounds | null {
    const suggested = suggestWktAxisOrder(text, order);
    if (suggested) {
      offeredText = text;
      reportImport("error", describeAxisSuggestion(suggested), suggested);
      return null;
    }
    offeredText = null;
    const result = parseShapeFile(text, { wktAxisOrder: order });
    const words = describeShapeImport(result);
    if (!result.ok || result.shapes.length === 0) {
      reportImport("error", words);
      return null;
    }
    if (
      getSnapshot().state.shapes.length + result.shapes.length >
      MAX_DRAWING_SHAPES
    ) {
      reportImport(
        "error",
        describeShapeImport({ ok: false, kind: "drawing-full" }),
      );
      return null;
    }
    const total =
      exportableShapes(getSnapshot().state.shapes).length +
      result.shapes.length;
    dispatch({ type: "import", shapes: result.shapes });
    reportImport(
      "success",
      total > MAX_SHARE_SHAPES
        ? message("common.followedBy", {
            first: words,
            second: LINK_LIMIT_NOTE,
          })
        : words,
    );
    return shapeInputBounds(result.shapes) ?? null;
  }

  async function importFile(): Promise<Bounds | null> {
    const opener = inputs.fileOpener();
    if (!opener) {
      return null;
    }
    const controller = importRequest.next();
    let text: string;
    try {
      // Opened before any await, so the browser still sees the press.
      ({ text } = await opener.open({
        accept: SHAPE_FILE_TYPES,
        maxBytes: MAX_IMPORT_BYTES,
        signal: controller.signal,
      }));
    } catch (error) {
      const kind = error instanceof FileOpenError ? error.kind : "unreadable";
      if (kind !== "canceled") {
        offeredText = null;
        reportImport("error", FILE_OPEN_MESSAGES[kind]);
      }
      return null;
    }
    return importText(text, getSnapshot().wktAxisOrder);
  }

  return {
    getSnapshot,
    subscribe,
    start() {
      running = true;
      if (getSnapshot().state.lastEvent !== spoken) {
        announceLastEvent();
      }
      return () => {
        running = false;
        cancelAnnouncement();
        importRequest.abort();
      };
    },
    setMode: (kind) => dispatch({ type: "setMode", kind }),
    showPoints,
    addPoint,
    placeAtCenter,
    moveSelectedTo,
    nudge,
    undo: () => dispatch({ type: "undo" }),
    redo: () => dispatch({ type: "redo" }),
    finish: () => dispatch({ type: "finish" }),
    cancel: () => dispatch({ type: "cancel" }),
    discardDraft() {
      if (draftOf(getSnapshot().state)) {
        dispatch({ type: "cancel" });
      }
    },
    select,
    deselect: () => dispatch({ type: "deselect" }),
    stepVertex: (delta) => dispatch({ type: "stepVertex", delta }),
    removeVertex() {
      const current = getSnapshot().state.selection;
      if (current && current.vertex !== null) {
        dispatch({
          type: "removeVertex",
          shapeId: current.shapeId,
          index: current.vertex,
        });
      }
    },
    insertAtCenter() {
      const at = center();
      const current = getSnapshot().state.selection;
      if (at && current && current.vertex !== null) {
        dispatch({
          type: "insertVertex",
          shapeId: current.shapeId,
          index: current.vertex + 1,
          at,
        });
      }
    },
    deleteSelected() {
      const current = getSnapshot().state.selection;
      if (current) {
        dispatch({ type: "deleteShape", shapeId: current.shapeId });
      }
    },
    deleteShape: (shapeId) => dispatch({ type: "deleteShape", shapeId }),
    clear: () => dispatch({ type: "clear" }),
    setRadiusToCenter() {
      const shape = selectedShape(getSnapshot().state);
      const at = center();
      const middle = shape?.vertices[0];
      if (shape?.kind === "circle" && at && middle) {
        setRadius(distanceMeters(middle, at));
      }
    },
    scaleRadius(factor) {
      const shape = selectedShape(getSnapshot().state);
      if (shape?.kind === "circle" && shape.radiusMeters !== undefined) {
        setRadius(shape.radiusMeters * factor, "radius-scale");
      }
    },
    onMapClick,
    selectAt,
    onHandleDrag,
    onHandleHover(id) {
      if (getSnapshot().hoveredHandle !== id) {
        show({ ...getSnapshot(), hoveredHandle: id });
      }
    },
    keyCommand,
    exportGeoJson: () =>
      exportFile(GEOJSON_FILENAME, "application/geo+json", shapesToGeoJsonText),
    exportCsv: () =>
      exportFile(CSV_FILENAME, "text/csv;charset=utf-8", shapesToCsv),
    exportWkt: () =>
      exportFile(WKT_FILENAME, "text/plain;charset=utf-8", shapesToWkt),
    copyLink,
    importFile,
    setWktAxisOrder(order) {
      offeredText = null;
      const { importFeedback } = getSnapshot();
      show({
        ...getSnapshot(),
        wktAxisOrder: order,
        importFeedback: importFeedback?.readAs ? null : importFeedback,
      });
    },
    rereadImport(order) {
      if (getSnapshot().wktAxisOrder !== order) {
        show({ ...getSnapshot(), wktAxisOrder: order });
      }
      return offeredText === null ? null : importText(offeredText, order);
    },
  };
}
