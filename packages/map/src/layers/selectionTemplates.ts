// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type Bounds,
  type LatLng,
  type LayerFeature,
  type MapAdapter,
  type MapPlacement,
  type PixelPoint,
  type PlacedPath,
  placePath,
  placePoint,
  visibleRuns,
} from "@mapcairn/core";
import { nothing, svg, type TemplateResult } from "lit";
import { roundPixel, toSvgPoints } from "../host/overlays/geometry";
import type { OverlayDrawing } from "../host/overlays/overlayTemplates";
import { boundsMeet } from "./boundsMeet";
import { nearestVisibleVertex } from "./highlightBadge";
import * as styles from "./Layers.css";
import {
  type FeatureOutline,
  featureBounds,
  featureOutlines,
  featurePosition,
} from "./mapFeatures";
import type { SelectedEntry, ShownSelection } from "./selectionResolve";

/** The most selected features drawn at once (200), so a large set stays cheap to redraw while the map moves. */
const MAX_HIGHLIGHTED_FEATURES = 200;

/** The most vertices one ring or line of a highlighted outline keeps (100); lower than the open card's outline, because up to 200 are drawn. */
const HIGHLIGHT_OUTLINE_POINTS = 100;

/** What is worked out from a feature once: nothing here depends on the view. */
interface Prepared {
  readonly bounds: Bounds | null;
  /** Where a point feature is, or null for a line or polygon. */
  readonly point: LatLng | null;
  /** The thinned rings and lines of a line or polygon. */
  readonly outlines: readonly FeatureOutline[];
}

/**
 * Prepared features by the feature object. The object a layer holds keeps its
 * identity until the layer loads again, so a map move prepares nothing.
 */
const prepared = new WeakMap<LayerFeature, Prepared>();

function prepare(feature: LayerFeature): Prepared {
  let found = prepared.get(feature);
  if (!found) {
    const { geometry } = feature;
    const [lng, lat] = geometry.type === "Point" ? geometry.coordinates : [];
    found = {
      bounds: featureBounds(feature),
      point: lat === undefined || lng === undefined ? null : { lat, lng },
      outlines: featureOutlines(feature, HIGHLIGHT_OUTLINE_POINTS),
    };
    prepared.set(feature, found);
  }
  return found;
}

/** Radius of the ring round the point whose card is open, in pixels. */
const MARKER_RING_RADIUS_PX = 16;

/** Radius of the ring round a selected point, in pixels; larger than the open card's ring so both read when one point is both. */
const POINT_RING_RADIUS_PX = 20;

/** Radius of a check badge, in pixels. */
const BADGE_RADIUS_PX = 8;

/** How far a point's badge sits right of and above its centre, in pixels. */
const POINT_BADGE_OFFSET_PX = 14;

/** The tick of a check badge, as a path round the badge's centre. */
const CHECK_PATH = "M-3.5 0.5 L-1 3 L3.5 -2.5";

/** An SVG path along a polygon's rings or a line, in map pixels, or null when it has none or any vertex is out of sight. */
function outlinePath(
  adapter: MapAdapter,
  feature: LayerFeature,
): string | null {
  const outlines = featureOutlines(feature);
  if (
    !outlines.every(({ points }) => points.every((p) => adapter.isVisible(p)))
  ) {
    return null;
  }
  const parts = outlines.map(({ points, closed }) => {
    const pixels = points.map((point) => {
      const { x, y } = adapter.project(point);
      return `${roundPixel(x)},${roundPixel(y)}`;
    });
    return `M${pixels.join(" L")}${closed ? " Z" : ""}`;
  });
  return parts.length > 0 ? parts.join(" ") : null;
}

/** Whether a feature is an area, whose outline gets the selection tint inside. */
function isArea(feature: LayerFeature): boolean {
  const { type } = feature.geometry;
  return type === "Polygon" || type === "MultiPolygon";
}

/**
 * A ring round the point whose card is open, or an outline of a line or
 * polygon, so the card and the map agree on which feature it is. Like every
 * overlay it is a picture of state the card already gives in words. Nothing is
 * drawn for a feature with no place or a point on the far side of a globe.
 */
export function selectionMarkerTemplate(
  map: MapAdapter,
  feature: LayerFeature,
): OverlayDrawing {
  if (feature.geometry.type !== "Point") {
    const path = outlinePath(map, feature);
    const ring = isArea(feature) ? styles.selectionArea : styles.selectionRing;
    return path
      ? svg`<g data-testid="selection-marker"><path class=${styles.selectionHalo} d=${path}></path><path class=${ring} d=${path}></path></g>`
      : nothing;
  }
  const position = featurePosition(feature);
  if (!position || !map.isVisible(position)) {
    return nothing;
  }
  const { x, y } = map.project(position);
  return svg`<g transform=${`translate(${roundPixel(x)} ${roundPixel(y)})`} data-testid="selection-marker"><circle class=${styles.selectionHalo} r=${MARKER_RING_RADIUS_PX}></circle><circle class=${styles.selectionRing} r=${MARKER_RING_RADIUS_PX}></circle></g>`;
}

function badge(at: PixelPoint): TemplateResult<2> {
  return svg`<g data-part="badge" transform=${`translate(${roundPixel(at.x)} ${roundPixel(at.y)})`}><circle class=${styles.highlightBadge} r=${BADGE_RADIUS_PX}></circle><path class=${styles.highlightCheck} d=${CHECK_PATH}></path></g>`;
}

/** One piece of an outline on its halo. Closed only when the whole ring is in sight. */
function piece(points: readonly PixelPoint[], closed: boolean) {
  const svgPoints = toSvgPoints(points);
  return closed
    ? svg`<polygon data-part="halo" class=${styles.highlightHalo} points=${svgPoints}></polygon><polygon data-part="outline" class=${styles.highlightArea} points=${svgPoints}></polygon>`
    : svg`<polyline data-part="halo" class=${styles.highlightHalo} points=${svgPoints}></polyline><polyline data-part="outline" class=${styles.highlightDashes} points=${svgPoints}></polyline>`;
}

function outline(path: PlacedPath) {
  if (path.closed && path.whole) {
    return piece(path.pixels, true);
  }
  return visibleRuns(path).map((run) => piece(run, false));
}

function pointHighlight(
  entry: ShownSelection,
  placement: MapPlacement,
): OverlayDrawing {
  const { point } = prepare(entry.feature);
  const at = point ? placePoint(point, placement) : null;
  if (!at) {
    return nothing;
  }
  return svg`<g data-testid="selection-highlight" data-kind="point"><g transform=${`translate(${roundPixel(at.x)} ${roundPixel(at.y)})`}><circle class=${styles.highlightHalo} r=${POINT_RING_RADIUS_PX} data-part="halo"></circle><circle class=${styles.highlightRing} r=${POINT_RING_RADIUS_PX} data-part="ring"></circle></g>${badge({ x: at.x + POINT_BADGE_OFFSET_PX, y: at.y - POINT_BADGE_OFFSET_PX })}</g>`;
}

function outlineHighlight(
  entry: ShownSelection,
  placement: MapPlacement,
  centre: PixelPoint | null,
): OverlayDrawing {
  const paths = prepare(entry.feature).outlines.map(({ points, closed }) =>
    placePath(points, closed, placement),
  );
  const nearest = centre ? nearestVisibleVertex(paths, centre) : null;
  return svg`<g data-testid="selection-highlight" data-kind="outline">${paths.map(outline)}${nearest ? badge(nearest) : nothing}</g>`;
}

/**
 * Marks the features of the selected set on the map, so the set and the map
 * agree on what is chosen. A point gets a ring and a check badge. A line or
 * polygon gets a dashed outline on a halo (the open card's ring is solid) and a
 * badge on the vertex in sight nearest the centre of the view; with no vertex
 * in sight the outline alone shows. An area seen whole is tinted inside.
 * Colour is never the only signal.
 *
 * Marks are placed like the draw tool's, so the nearest copy of the world,
 * great-circle curves and the horizon of a globe apply. At most 200 features
 * are drawn, each with outlines thinned to 100 vertices, and only those whose
 * box meets `bounds`, the view. A reference that is not shown has no mark.
 * Like the card's ring, the marks are left out of a saved image.
 */
export function selectionHighlightsTemplate(
  placement: MapPlacement,
  bounds: Bounds,
  entries: readonly SelectedEntry[],
): OverlayDrawing {
  const centre = placement.isVisible(placement.view.center)
    ? placement.project(placement.view.center)
    : null;
  const inView: ShownSelection[] = [];
  for (const entry of entries) {
    if (inView.length === MAX_HIGHLIGHTED_FEATURES) {
      break;
    }
    if (entry.status !== "shown") {
      continue;
    }
    const { bounds: featureBox } = prepare(entry.feature);
    if (featureBox && boundsMeet(bounds, featureBox)) {
      inView.push(entry);
    }
  }
  return svg`<g data-testid="selection-highlights">${inView.map((entry) =>
    entry.feature.geometry.type === "Point"
      ? pointHighlight(entry, placement)
      : outlineHighlight(entry, placement, centre),
  )}</g>`;
}
