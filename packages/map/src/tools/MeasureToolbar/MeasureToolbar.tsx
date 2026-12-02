// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ReadingDirection } from "@mapcairn/core";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import { elementHost } from "./MeasureToolbar.css";
import type { MeasureToolbarElement } from "./MeasureToolbarElement";
import type { MeasureToolbarContent } from "./measureToolbarContent";
import type { UseMeasure } from "./useMeasure";

/** Props for {@link MeasureToolbar}. */
export interface MeasureToolbarProps {
  /**
   * Every word of the toolbar, with the landmark's name
   * (`measureToolbarContent`). Hand over the same object until a word
   * changes, or the toolbar draws again on every commit.
   */
  readonly content: MeasureToolbarContent;
  /** The page's reading direction, which the switch's arrow keys follow. */
  readonly direction: ReadingDirection;
  /** The measurement state from `useMeasureOf`. */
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
 *   (`MeasureToolbarElement`); this part takes its words and the reading
 *   direction as properties, takes the measurement state (`useMeasureOf`,
 *   which the map overlay shares) and hands the element what it shows and a
 *   callback for each thing a person can do.
 *   The total is plain text. It is read out by the announcer after the points
 *   settle (see `createMeasureSession`), not by a live region of its own.
 *   The controls are all reachable with Tab rather than a single roving tab
 *   stop, which keeps the mode switch's own arrow keys unambiguous.
 */
export function MeasureToolbar({
  content,
  direction,
  measure,
  onAddPointAtCentre,
  onDone,
}: MeasureToolbarProps) {
  const { mode, points, readout, setMode, undo, clear } = measure;
  const elements = useLoadedPrivateElements();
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
