// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { Bounds, UnitSystem, WktAxisOrder } from "@mapcairn/core";
import {
  FIT_MAX_ZOOM,
  fitPadding,
  type RevealGeometry,
  type RevealMap,
} from "../../layers/reveal";
import { memoLast } from "../../lit/memoLast";
import type { DrawView } from "../../tools/DrawToolbar/drawView";
import type { PartBinding } from "../SheetContent/partBinding";
import type { ShapesSectionElement } from "./ShapesSectionElement";
import {
  type ShapeRow,
  type ShapesContent,
  shapeRows,
  shapesContent,
} from "./shapesContent";

/** What the Shapes section is drawn from. */
export interface ShapesInputs {
  /** The drawing the section lists and changes. */
  readonly draw: DrawView;
  /** The units the lengths and areas are shown in. */
  readonly units: UnitSystem;
  /** Whether there is a file opener, so shapes can be imported. */
  readonly canImport: boolean;
  /** Whether there is a real clipboard and address to make a link with. */
  readonly canCopyLink: boolean;
  /** The map an import is fitted into, or null where there is none. */
  readonly map: Pick<RevealMap, "fitBounds"> | null;
  /** Where the chrome covers the map, and the page's reading direction. */
  readonly geometry: RevealGeometry;
}

/**
 * Hands the Shapes section its words, its rows and what the drawing says, and
 * fits the map to what an import added, in the part the sheet or side panel
 * leaves free.
 */
export function createShapesBinding(): PartBinding<
  ShapesSectionElement,
  ShapesInputs
> {
  const content = memoLast<ShapesContent>();
  const rows = memoLast<readonly ShapeRow[]>();
  return {
    draw(section, inputs, { headingId, messages }) {
      const { draw, units, canImport, canCopyLink, map, geometry } = inputs;
      const { shapes, selection, feedback, importFeedback } = draw;
      const selectedId = selection?.shapeId ?? null;
      const fitTo = (bounds: Bounds | null) => {
        if (bounds) {
          map?.fitBounds(bounds, {
            maxZoom: FIT_MAX_ZOOM,
            padding: fitPadding({
              layout: geometry.layout,
              viewport: geometry.viewport,
              panelEdge: geometry.panelEdge,
              direction: geometry.direction,
            }),
          });
        }
      };
      section.headingId = headingId;
      section.content = content([messages, canCopyLink], () =>
        shapesContent(messages, { canCopyLink }),
      );
      section.rows = rows([shapes, selectedId, units, messages], () =>
        shapeRows(shapes, selectedId, units, messages),
      );
      section.hasSelection = selection !== null;
      section.canImport = canImport;
      section.canCopyLink = canCopyLink;
      section.axisOrder = draw.wktAxisOrder;
      section.feedback = feedback;
      section.importFeedback = importFeedback;
      section.rereadAs = importFeedback?.readAs;
      section.select = (shapeId) => draw.select(shapeId);
      section.deleteSelected = draw.deleteSelected;
      section.clear = draw.clear;
      // Called straight from the press, so the browser shows the picker.
      section.importFile = () => void draw.importFile().then(fitTo);
      section.setAxisOrder = draw.setWktAxisOrder;
      section.reread = (order: WktAxisOrder) => fitTo(draw.rereadImport(order));
      section.exportGeoJson = () => void draw.exportGeoJson();
      section.exportCsv = () => void draw.exportCsv();
      section.exportWkt = () => void draw.exportWkt();
      section.copyLink = () => void draw.copyLink();
    },
  };
}
