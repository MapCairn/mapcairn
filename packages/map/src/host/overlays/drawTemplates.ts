// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  circleRing,
  type DrawSelection,
  type DrawShape,
  distanceMetres,
  type LatLng,
  type MapEditHandle,
  type MapPlacement,
  type PixelPoint,
  type PlacedPath,
  placePath,
  placePoint,
  shapeRing,
  visibleRuns,
} from "@mapcairn/core";
import { nothing, svg, type TemplateResult } from "lit";
import { ifDefined } from "lit/directives/if-defined.js";
import { roundPixel, toSvgPoints } from "./geometry";
import * as styles from "./overlays.css";
import type { OverlayDrawing } from "./overlayTemplates";

/** Radius of a point shape's marker, in pixels. */
const DRAW_POINT_RADIUS_PX = 7;

/** Radius of a vertex handle, in pixels. The press reaches further than this. */
const DRAW_VERTEX_RADIUS_PX = 7;

/** Radius of the selected vertex's handle, in pixels, so it stands apart by size as well as fill. */
const DRAW_SELECTED_VERTEX_RADIUS_PX = 10;

/** Radius of a midpoint handle, in pixels. */
const DRAW_MIDPOINT_RADIUS_PX = 4;

/** Half the side of a circle's radius handle, in pixels. */
const DRAW_RADIUS_HANDLE_HALF_PX = 7;

/** How much larger, in pixels, a handle is drawn while the mouse is over it. */
const HOVER_GROWTH_PX = 2;

/** How many positions the preview ring of a circle being drawn has. */
const PREVIEW_RING_STEPS = 48;

/** What the draw tool's drawing shows. */
export interface DrawScene {
  /** Every shape, finished or being drawn. */
  readonly shapes: readonly DrawShape[];
  /** The selected shape and vertex. */
  readonly selection: DrawSelection | null;
  /**
   * The handles to draw, normally those of the selected shape. Empty while the
   * tool is closed, so finished shapes show with no handles.
   */
  readonly handles: readonly MapEditHandle[];
  /** The handle a mouse is over, drawn larger. */
  readonly hoveredHandle: string | null;
  /** The position under the pointer, for the dashed preview of the next edge. */
  readonly hover?: LatLng;
}

/** A line with a halo beneath it, open or closed. */
function haloPath(
  points: readonly PixelPoint[],
  closed: boolean,
  className: string,
): TemplateResult<2> {
  const svgPoints = toSvgPoints(points);
  return closed
    ? svg`<polygon class=${styles.measureHalo} points=${svgPoints}></polygon><polygon class=${className} points=${svgPoints}></polygon>`
    : svg`<polyline class=${styles.measureHalo} points=${svgPoints}></polyline><polyline class=${className} points=${svgPoints}></polyline>`;
}

/**
 * An outline: the whole closed path while all of it is in sight, otherwise
 * the runs of visible points, each as an open line.
 */
function outline(path: PlacedPath, className: string): TemplateResult<2> {
  if (path.closed && path.whole) {
    return haloPath(path.pixels, true, className);
  }
  return svg`${visibleRuns(path).map((run) => haloPath(run, false, className))}`;
}

function shapeClass(shape: DrawShape, selected: boolean): string {
  if (!shape.done) {
    return styles.drawDraft;
  }
  return selected ? styles.drawLineSelected : styles.drawLine;
}

/** A closed path's fill, drawn only while all of its outline is in sight. */
function fillOf(path: PlacedPath): OverlayDrawing {
  return path.whole
    ? svg`<polygon class=${styles.drawFill} points=${toSvgPoints(path.pixels)}></polygon>`
    : nothing;
}

/** One shape: its fill, outline and, for a point, its marker. */
function shapeTemplate(
  shape: DrawShape,
  selected: boolean,
  placement: MapPlacement,
): OverlayDrawing {
  const className = shapeClass(shape, selected);
  const first = shape.vertices[0];
  if (!first) {
    return nothing;
  }
  const selectedMark = selected ? "true" : "false";
  const doneMark = shape.done ? "true" : "false";
  if (shape.kind === "point") {
    const at = placePoint(first, placement);
    return at
      ? svg`<circle data-testid="draw-shape" data-shape-id=${shape.id} data-kind=${shape.kind} data-selected=${selectedMark} data-done=${doneMark} class=${selected ? styles.drawPointSelected : styles.drawPoint} cx=${roundPixel(at.x)} cy=${roundPixel(at.y)} r=${DRAW_POINT_RADIUS_PX}></circle>`
      : nothing;
  }
  const group = (inside: OverlayDrawing): OverlayDrawing =>
    svg`<g data-testid="draw-shape" data-shape-id=${shape.id} data-kind=${shape.kind} data-selected=${selectedMark} data-done=${doneMark}>${inside}</g>`;
  if (shape.kind === "line") {
    return shape.vertices.length >= 2
      ? group(outline(placePath(shape.vertices, false, placement), className))
      : nothing;
  }
  if (shape.kind === "circle") {
    const ring = placePath(shapeRing(shape), true, placement);
    return ring.pixels.length >= 3
      ? group(svg`${fillOf(ring)}${outline(ring, className)}`)
      : nothing;
  }
  if (shape.vertices.length < 3) {
    return shape.vertices.length === 2
      ? group(outline(placePath(shape.vertices, false, placement), className))
      : nothing;
  }
  const path = placePath(shape.vertices, true, placement);
  return group(svg`${fillOf(path)}${outline(path, className)}`);
}

/** The dashed edge from the last vertex of the shape being drawn to the pointer. */
function previewTemplate(
  draft: DrawShape,
  hover: LatLng,
  placement: MapPlacement,
): OverlayDrawing {
  const last = draft.vertices.at(-1);
  const first = draft.vertices[0];
  if (!last || !first) {
    return nothing;
  }
  if (draft.kind === "circle") {
    const radius = distanceMetres(first, hover);
    return radius > 0
      ? outline(
          placePath(
            circleRing(first, radius, PREVIEW_RING_STEPS),
            true,
            placement,
          ),
          styles.measurePreview,
        )
      : nothing;
  }
  const path =
    draft.kind === "polygon" && draft.vertices.length >= 2
      ? [last, hover, first]
      : [last, hover];
  return outline(placePath(path, false, placement), styles.measurePreview);
}

/** One handle: a circle for a vertex, a small one for a midpoint and a square for a radius. */
function handleTemplate(
  handle: MapEditHandle,
  at: PixelPoint,
  selected: boolean,
  hovered: boolean,
): TemplateResult<2> {
  const selectedMark = selected ? "true" : "false";
  const hoveredMark = hovered ? "true" : "false";
  const cx = roundPixel(at.x);
  const cy = roundPixel(at.y);
  const growth = hovered ? HOVER_GROWTH_PX : 0;
  if (handle.kind === "radius") {
    const half = DRAW_RADIUS_HANDLE_HALF_PX + growth;
    return svg`<rect data-testid="draw-handle" data-handle-id=${handle.id} data-handle-kind=${handle.kind} data-selected=${selectedMark} data-hovered=${hoveredMark} class=${styles.drawRadiusHandle} x=${cx - half} y=${cy - half} width=${half * 2} height=${half * 2}></rect>`;
  }
  if (handle.kind === "midpoint") {
    return svg`<circle data-testid="draw-handle" data-handle-id=${handle.id} data-handle-kind=${handle.kind} data-selected=${selectedMark} data-hovered=${hoveredMark} class=${styles.drawMidpoint} cx=${cx} cy=${cy} r=${DRAW_MIDPOINT_RADIUS_PX + growth}></circle>`;
  }
  const base = selected
    ? DRAW_SELECTED_VERTEX_RADIUS_PX
    : DRAW_VERTEX_RADIUS_PX;
  return svg`<circle data-testid="draw-handle" data-handle-id=${handle.id} data-handle-kind=${handle.kind} data-selected=${selectedMark} data-hovered=${hoveredMark} class=${selected ? styles.drawVertexSelected : styles.drawVertex} cx=${cx} cy=${cy} r=${base + growth}></circle>`;
}

function isSelectedHandle(
  handle: MapEditHandle,
  selection: DrawSelection | null,
): boolean {
  return (
    selection !== null &&
    selection.vertex !== null &&
    handle.id === `${selection.shapeId}:v:${selection.vertex}`
  );
}

/**
 * The draw tool's drawing: every shape with its fill and outline, the
 * unfinished one dashed, the selected one drawn heavier, a dashed preview of
 * the next edge, and the handles of the selected shape. It is the contents of
 * one group, which takes `testId`.
 *
 * @remarks Edges go the short way across the antimeridian. On a globe each
 *   edge follows its great circle and stops at the horizon: a point or
 *   handle beyond it is left out, and a closed shape's fill is drawn only
 *   while all of its outline is in sight. Selection is shown by weight,
 *   handles and a filled vertex as well as colour. The overlay never takes the
 *   pointer: the adapter owns the press on a handle, and this only draws where
 *   the handles are.
 */
export function drawTemplate(
  placement: MapPlacement,
  { shapes, selection, handles, hoveredHandle, hover }: DrawScene,
  testId?: string,
): OverlayDrawing {
  const draft = shapes.find((shape) => !shape.done);
  const ordered = [
    ...shapes.filter((shape) => shape.id !== selection?.shapeId),
    ...shapes.filter((shape) => shape.id === selection?.shapeId),
  ];
  return svg`<g data-testid=${ifDefined(testId)}>${ordered.map((shape) =>
    shapeTemplate(shape, shape.id === selection?.shapeId, placement),
  )}${draft && hover ? previewTemplate(draft, hover, placement) : nothing}${handles.map(
    (handle) => {
      const at = placePoint(handle.position, placement);
      return at
        ? handleTemplate(
            handle,
            at,
            isSelectedHandle(handle, selection),
            handle.id === hoveredHandle,
          )
        : nothing;
    },
  )}</g>`;
}
