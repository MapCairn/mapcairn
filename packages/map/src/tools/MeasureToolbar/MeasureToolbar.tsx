// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useMemo } from "react";
import { useReadingDirection } from "../../hooks/useReadingDirection";
import { useLandmarkName } from "../../host/useLandmarkName";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import { useMessages } from "../../services";
import { elementHost } from "./MeasureToolbar.css";
import type { MeasureToolbarElement } from "./MeasureToolbarElement";
import { measureToolbarContent } from "./measureToolbarContent";
import type { UseMeasure } from "./useMeasure";

/** Props for {@link MeasureToolbar}. */
export interface MeasureToolbarProps {
  /** The measurement state from `useMeasure`. */
  readonly measure: UseMeasure;
  /** Called by "Add point at map centre", the keyboard and single-tap way to place a point. */
  readonly onAddPointAtCentre: () => void;
  /** Called by "Done". */
  readonly onDone: () => void;
}

/**
 * The measure toolbar: a Distance or Area switch, the running total, buttons
 * to add a point at the map centre, undo and clear, and Done. It sits in a
 * landmark named "Measurement", so it is inside a landmark wherever the host
 * places it.
 *
 * On mount focus moves to its first button, because the person has just
 * chosen Measure and the next thing to do is here. The bottom-centre slot it
 * sits in is what the slots below it ride above.
 * @remarks The toolbar is drawn by a private element
 *   (`MeasureToolbarElement`); this part looks up the words, keeps the
 *   measurement state (`useMeasure`, which the map overlay shares) and hands
 *   the element what it shows and a callback for each thing a person can do.
 *   The total is plain text. It is read out by the announcer after the points
 *   settle (see `useMeasure`), not by a live region of its own.
 *   The controls are all reachable with Tab rather than a single roving tab
 *   stop, which keeps the mode switch's own arrow keys unambiguous.
 *   The published edge is `getBoundingClientRect().top`, in viewport pixels,
 *   which equals the chrome container's own coordinates when the container
 *   fills the viewport.
 */
export function MeasureToolbar({
  measure,
  onAddPointAtCentre,
  onDone,
}: MeasureToolbarProps) {
  const { mode, points, readout, setMode, undo, clear } = measure;
  const messages = useMessages();
  const landmarkName = useLandmarkName("tools.measure.region");
  const direction = useReadingDirection();
  const elements = useLoadedPrivateElements();
  // A new object would draw the toolbar again on every commit, so the words
  // are rebuilt only when the catalogue or the landmark's name changes.
  const content = useMemo(
    () => measureToolbarContent(messages, landmarkName),
    [messages, landmarkName],
  );
  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<MeasureToolbarElement>
      tag={elements.value.measure}
      className={elementHost}
      configure={(toolbar) => {
        toolbar.content = content;
        toolbar.mode = mode;
        toolbar.readout = readout;
        toolbar.empty = points.length === 0;
        toolbar.direction = direction;
        toolbar.setMode = setMode;
        toolbar.addPoint = onAddPointAtCentre;
        toolbar.undo = undo;
        toolbar.clear = clear;
        toolbar.done = onDone;
      }}
    />
  );
}
