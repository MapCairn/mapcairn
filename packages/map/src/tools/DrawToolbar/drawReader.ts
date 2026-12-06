// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  DRAW_ISSUE_MESSAGES,
  type DrawShape,
  draftOf,
  editHandlesFor,
  formatMessage,
  formatShapeMeasure,
  type MapProjection,
  type Message,
  type MessageCatalogue,
  message,
  selectedShape,
  type UnitSystem,
  validateShape,
} from "@mapcairn/core";
import { memoLast } from "../../lit/memoLast";
import type { DrawSession } from "./drawSession";
import type { DrawView } from "./drawView";

/** What the Draw tool's view depends on besides the session. */
export interface DrawReaderInputs {
  /** The units the measure is given in. */
  readonly units: UnitSystem;
  /** Whether the tool is open: only then are the edit handles offered. */
  readonly active: boolean;
  /** The shape of the map, which decides where handles go on a globe. */
  readonly projection: MapProjection;
  /** The catalogue the status, the measure and the issue are worded in. */
  readonly messages: MessageCatalogue;
}

/** The Draw tool as the interface reads it, for any reader. */
export interface DrawReader {
  /**
   * The tool's state and every action on it. The same object until the
   * session's state or an input changes.
   */
  read(inputs: DrawReaderInputs): DrawView;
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
 * Reads a draw session as {@link DrawView}, with no framework: it works out
 * what the toolbar shows (the line of status, the measure, the handles and
 * why a shape is not valid) and keeps each part while what it is made from is
 * the same. It never starts or stops the session (`DrawSession.start`).
 *
 * @param session The session the map's mount made.
 */
export function createDrawReader(session: DrawSession): DrawReader {
  const handlesMemo = memoLast<DrawView["handles"]>();
  const issueMemo = memoLast<DrawView["issue"]>();
  const wholeMemo = memoLast<DrawView>();

  return {
    read({ units, active, projection, messages }) {
      const snapshot = session.getSnapshot();
      return wholeMemo([snapshot, units, active, projection, messages], () => {
        const { state, hoveredHandle, feedback, importFeedback, wktAxisOrder } =
          snapshot;
        const format = (toFormat: Message) => formatMessage(messages, toFormat);
        const { shapes, selection } = state;
        const draft = draftOf(state);
        const selected = selectedShape(state);
        const handles = handlesMemo(
          [active, shapes, selection, projection],
          () => (active ? editHandlesFor(shapes, selection, projection) : []),
        );
        const issue = issueMemo([selected], () =>
          selected?.done ? validateShape(selected) : null,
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
          selectAt: session.selectAt,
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
      });
    },
  };
}
