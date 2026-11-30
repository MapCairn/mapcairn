// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { Bounds, WktAxisOrder } from "@mapcairn/core";
import { type Ref, useContext, useId, useMemo, useRef } from "react";
import { useChromeLayout } from "../../chrome/layoutContext";
import { useReadingDirection } from "../../hooks/useReadingDirection";
import { MapContext } from "../../host";
import { FIT_MAX_ZOOM, fitPadding } from "../../layers/reveal";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import { useFileOpener, useMessages, useSettings } from "../../services";
import { useAnyStandIn } from "../../services/standIns";
import type { UseDraw } from "../../tools/DrawToolbar";
import type { HeadingLevel } from "../Section";
import { elementHost } from "../Section/Section.css";
import { useSectionHeadingRef } from "../Section/useSectionHeadingRef";
import type { ShapesSectionElement } from "./ShapesSectionElement";
import { shapeRows, shapesContent } from "./shapesContent";

/** Props for {@link ShapesSection}. */
export interface ShapesSectionProps {
  /** The drawing state from `useDraw`. */
  readonly draw: UseDraw;
  /** The heading level. Defaults to 3, below the sheet's h2 title. */
  readonly headingLevel?: HeadingLevel;
  /** Receives the heading, so the sheet can focus it. */
  readonly headingRef?: Ref<HTMLHeadingElement>;
}

/**
 * Fits the map to imported shapes in the part the sheet or side panel leaves
 * free, as Show on map does for a feature.
 */
function useFitToImport(): (bounds: Bounds) => void {
  const adapter = useContext(MapContext)?.adapter ?? null;
  const { layout, viewport, panelEdge } = useChromeLayout();
  const direction = useReadingDirection();
  return (bounds) => {
    if (!adapter) {
      return;
    }
    adapter.fitBounds(bounds, {
      maxZoom: FIT_MAX_ZOOM,
      padding: fitPadding({ layout, viewport, panelEdge, direction }),
    });
  };
}

/**
 * The shapes the person has drawn: a list where each row selects a shape (so
 * it can be edited with the keyboard from the draw tool), buttons to delete
 * the selected shape or all of them, an import from a GeoJSON, GPX, KML, CSV or WKT file
 * (when the host supplies a file opener),
 * and the export buttons. Shapes are saved to a file or into a link only when
 * a button is pressed, a file is read only on this device, and the note says
 * so. The map fits to what an import added.
 *
 * @remarks The section is drawn by a private element
 *   (`ShapesSectionElement`); this part reads the services and the map, fits
 *   the map to an import, and hands the element its words, its rows and what
 *   the drawing says.
 */
export function ShapesSection({
  draw,
  headingLevel = 3,
  headingRef,
}: ShapesSectionProps) {
  const { settings } = useSettings();
  const messages = useMessages();
  const headingId = useId();
  const elements = useLoadedPrivateElements();
  const element = useRef<ShapesSectionElement>(null);
  const fitToImport = useFitToImport();
  const canImport = useFileOpener() !== undefined;
  // A link needs a clipboard to reach the person and an address to point at.
  const canCopyLink = !useAnyStandIn("clipboard", "url");
  const { shapes, selection, feedback, importFeedback } = draw;
  const selectedId = selection?.shapeId ?? null;
  useSectionHeadingRef(headingRef, element, elements.status, headingLevel);
  // A new object would draw the section again on every commit, so the words
  // and the rows are rebuilt only when what they are made of changes.
  const content = useMemo(
    () => shapesContent(messages, { canCopyLink }),
    [messages, canCopyLink],
  );
  const rows = useMemo(
    () => shapeRows(shapes, selectedId, settings.units, messages),
    [shapes, selectedId, settings.units, messages],
  );

  const fitTo = (bounds: Bounds | null) => {
    if (bounds) {
      fitToImport(bounds);
    }
  };

  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<ShapesSectionElement>
      tag={elements.value.shapes}
      className={elementHost}
      elementRef={element}
      configure={(section) => {
        section.headingId = headingId;
        section.headingLevel = headingLevel;
        section.content = content;
        section.rows = rows;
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
        section.reread = (order: WktAxisOrder) =>
          fitTo(draw.rereadImport(order));
        section.exportGeoJson = () => void draw.exportGeoJson();
        section.exportCsv = () => void draw.exportCsv();
        section.exportWkt = () => void draw.exportWkt();
        section.copyLink = () => void draw.copyLink();
      }}
    />
  );
}
