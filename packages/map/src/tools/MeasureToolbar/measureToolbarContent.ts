// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";
import type { MeasureMode } from "./measureView";

/** One choice of the mode switch. */
export interface MeasureModeContent {
  /** The mode a person chooses. */
  readonly value: MeasureMode;
  /** The visible text, which names the choice. */
  readonly label: string;
}

/** Every word the measure toolbar says. */
export interface MeasureToolbarContent {
  /** The name of the landmark the toolbar sits in. */
  readonly landmarkName: string;
  /** The name of the toolbar and of the mode switch. */
  readonly label: string;
  /** Distance, then Area. */
  readonly modes: readonly MeasureModeContent[];
  /** The hidden text that leads the readout, so it reads as "Total 1.25 km". */
  readonly total: string;
  /** The name of the button that adds a point at the map centre. */
  readonly addPoint: string;
  /** The name of the undo button. */
  readonly undo: string;
  /** The name of the clear button. */
  readonly clear: string;
  /** The text of the Done button. */
  readonly done: string;
  /** The instruction line. */
  readonly hint: string;
}

/**
 * What the measure toolbar says, looked up in the catalogue key by key, so the
 * element it is drawn by holds no copy and calls no catalogue. The landmark's
 * name comes from the caller because it depends on the map's label.
 */
export function measureToolbarContent(
  { t }: MessageCatalogue,
  landmarkName: string,
): MeasureToolbarContent {
  return {
    landmarkName,
    label: t("tools.measure.label", {}),
    modes: [
      { value: "distance", label: t("tools.measure.distance", {}) },
      { value: "area", label: t("tools.measure.area", {}) },
    ],
    total: t("tools.measure.total", {}),
    addPoint: t("tools.addPointAtCentre", {}),
    undo: t("tools.measure.undo", {}),
    clear: t("tools.measure.clear", {}),
    done: t("tools.done", {}),
    hint: t("tools.measure.hint", {}),
  };
}
