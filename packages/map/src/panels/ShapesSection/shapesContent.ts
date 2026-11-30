// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type DrawShape,
  formatShapeMeasure,
  type MessageCatalogue,
  type UnitSystem,
  type WktAxisOrder,
} from "@mapcairn/core";

/** The text for each WKT axis order, by the order. */
export type AxisOrderText = Readonly<Record<WktAxisOrder, string>>;

/** What the Shapes section says, in the active language. */
export interface ShapesContent {
  readonly title: string;
  /** Said in place of the list while nothing is drawn. */
  readonly empty: string;
  /** The accessible name of the list of shapes. */
  readonly listLabel: string;
  readonly deleteSelected: string;
  readonly deleteAll: string;
  readonly importHeading: string;
  /** The label of the WKT coordinate order select. */
  readonly axisOrderLabel: string;
  /** The select's options. */
  readonly axisOrders: AxisOrderText;
  readonly import: string;
  /** The button that reads the offered file in the other order, by the order it offers. */
  readonly rereads: AxisOrderText;
  readonly exportHeading: string;
  readonly downloadGeoJson: string;
  readonly downloadCsv: string;
  readonly downloadWkt: string;
  readonly copyLink: string;
  /** Says that nothing is stored or uploaded, and what a link holds when there is one to copy. */
  readonly storageNote: string;
}

/** The outcome of an import, export or copy, as the section shows it. */
export interface ShapesFeedback {
  /** Whether it went well, which picks the icon. */
  readonly kind: "success" | "error";
  /** What to say, already in the active language. */
  readonly text: string;
}

/** What decides which words Shapes says. */
export interface ShapesContentOptions {
  /** Whether the host has a clipboard and an address to point a link at. */
  readonly canCopyLink: boolean;
}

/** Every word of the Shapes section, looked up by key in the catalogue. */
export function shapesContent(
  { t }: MessageCatalogue,
  { canCopyLink }: ShapesContentOptions,
): ShapesContent {
  return {
    title: t("panels.shapes.title", {}),
    empty: t("panels.shapes.empty", {}),
    listLabel: t("panels.shapes.listLabel", {}),
    deleteSelected: t("panels.shapes.deleteSelected", {}),
    deleteAll: t("panels.shapes.deleteAll", {}),
    importHeading: t("panels.shapes.importHeading", {}),
    axisOrderLabel: t("panels.shapes.axisOrderLabel", {}),
    axisOrders: {
      "lng-lat": t("panels.shapes.axisOrder.lng-lat", {}),
      "lat-lng": t("panels.shapes.axisOrder.lat-lng", {}),
    },
    import: t("panels.shapes.import", {}),
    rereads: {
      "lng-lat": t("panels.shapes.axisReread.lng-lat", {}),
      "lat-lng": t("panels.shapes.axisReread.lat-lng", {}),
    },
    exportHeading: t("panels.shapes.exportHeading", {}),
    downloadGeoJson: t("panels.shapes.downloadGeoJson", {}),
    downloadCsv: t("panels.shapes.downloadCsv", {}),
    downloadWkt: t("panels.shapes.downloadWkt", {}),
    copyLink: t("panels.shapes.copyLink", {}),
    storageNote: canCopyLink
      ? t("panels.shapes.storageNote", {})
      : t("panels.shapes.storageNoteWithoutLink", {}),
  };
}

/** One shape of the list, as the element draws it. */
export interface ShapeRow {
  readonly id: string;
  /** The shape's name, with "unfinished" while it is being drawn. */
  readonly label: string;
  /** Its measures, or an empty text when there is nothing to measure. */
  readonly secondary: string;
  /** Whether it is the selected shape. */
  readonly selected: boolean;
}

/**
 * The rows of the list: each shape's name and measures, written for the
 * language of `messages` and in `units`, with the selected one marked.
 */
export function shapeRows(
  shapes: readonly DrawShape[],
  selectedId: string | null,
  units: UnitSystem,
  messages: MessageCatalogue,
): readonly ShapeRow[] {
  return shapes.map((shape) => ({
    id: shape.id,
    label: shape.done
      ? shape.label
      : messages.t("panels.shapes.unfinished", { label: shape.label }),
    secondary: formatShapeMeasure(shape, units, messages),
    selected: shape.id === selectedId,
  }));
}
