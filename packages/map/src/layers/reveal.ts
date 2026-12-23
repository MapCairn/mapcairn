// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

import type { ReadingDirection } from "@mapcairn/core";
import {
  type Bounds,
  boundsAroundPoint,
  type ChromeLayout,
  computeDetentHeights,
  type LatLng,
  type LayerFeature,
  type MapAdapter,
  type MapFitOptions,
  nearestLongitude,
  type PixelPoint,
  type SheetDetent,
} from "@mapcairn/core";
import type { DataLayers } from "./dataLayers";
import { featureBounds, featurePosition } from "./mapFeatures";

/**
 * The detent a bottom sheet rests at when a feature is shown, so its card and
 * the map share the screen. The host raises or lowers the sheet to it after
 * "Show on map" and after a tap on a point.
 */
export const REVEAL_DETENT: SheetDetent = "half";

/** How far inside the free part of the map a revealed point must lie, in pixels. */
export const REVEAL_CLEARANCE = 64;

/** What the reveal needs to know about the chrome. */
export interface RevealGeometry {
  readonly layout: ChromeLayout;
  /** The size of the chrome container, which is the map's size. */
  readonly viewport: { readonly width: number; readonly height: number };
  /** The distance from inline-start to the open panel's far edge, once measured. */
  readonly panelEdge: number | null;
  /** Where the bottom-center slot (the Draw toolbar and any status lines above it) starts, in pixels from the map's top, or null while it is empty. A fit keeps clear of it. */
  readonly toolbarTop?: number | null;
  /** The lower edge of what floats at the top start (the search pill, and the bar under it where no panel is open), in pixels from the map's top, or null while it is not measured. */
  readonly topStartBottom?: number | null;
  /** How far the end stack reaches in from the end edge, in pixels, or null while it is not measured. */
  readonly endStackEdge?: number | null;
  /** The reading direction. Defaults to left to right. */
  readonly direction?: ReadingDirection;
}

type Padding = NonNullable<MapFitOptions["padding"]>;

/** The closest a fit to a result zooms, so a short route or a single point keeps its surroundings. */
export const FIT_MAX_ZOOM = 16;

/**
 * Room kept round a fitted result, in pixels: the search pill above it and the
 * end stack beside it are bigger than the plain margin, so nothing is drawn
 * under them.
 */
const FIT_CLEARANCE_PX = 32;
const FIT_CLEARANCE_TOP_PX = 88;
const FIT_CLEARANCE_END_PX = 80;

/** Room kept beyond a measured edge of the chrome, in pixels. The measured edge counts only where it is further than the room above. */
const FIT_MEASURED_GAP_PX = 16;

/**
 * The part of the map the sheet (at {@link REVEAL_DETENT}) or the side panel
 * covers, as fit padding.
 * @returns `null` while the map has no size, or when the cover would leave no
 *   map to look at.
 */
export function coveredPadding(geometry: RevealGeometry): Padding | null {
  const { layout, viewport, panelEdge, direction = "ltr" } = geometry;
  const padding: Padding =
    layout === "panel"
      ? {
          top: 0,
          right: direction === "rtl" ? (panelEdge ?? 0) : 0,
          bottom: 0,
          left: direction === "ltr" ? (panelEdge ?? 0) : 0,
        }
      : {
          top: 0,
          right: 0,
          bottom: computeDetentHeights({
            viewportHeight: viewport.height,
            insetBottom: 0,
          })[REVEAL_DETENT],
          left: 0,
        };
  const width = viewport.width - padding.left - padding.right;
  const height = viewport.height - padding.top - padding.bottom;
  return width > 0 && height > 0 ? padding : null;
}

/**
 * The middle of the part of the map the sheet (at {@link REVEAL_DETENT}) or
 * the side panel leaves free, in pixels from the map's top left. A tool that
 * works "at the map center" uses it, so its target is never under the sheet.
 * @returns `null` while the map has no size, so the caller falls back to the
 *   center of the whole map.
 */
export function freeCenter(
  geometry: RevealGeometry,
): { readonly x: number; readonly y: number } | null {
  const padding = coveredPadding(geometry);
  if (!padding) {
    return null;
  }
  const { width, height } = geometry.viewport;
  return {
    x: (padding.left + width - padding.right) / 2,
    y: (padding.top + height - padding.bottom) / 2,
  };
}

/**
 * How far to pan the map so a point shows clear of the sheet or side panel.
 * @param point - Where the point is now, in pixels from the map's top left.
 * @returns The pan in pixels that puts the point in the middle of the free
 *   part of the map, or `null` when it is already comfortably inside it (a
 *   point that is visible is never moved).
 */
export function revealOffset(
  point: { readonly x: number; readonly y: number },
  geometry: RevealGeometry,
): { readonly dx: number; readonly dy: number } | null {
  return offsetIntoFree(point, geometry, () => REVEAL_CLEARANCE);
}

/**
 * How far to pan the map so the sheet or side panel does not hide a point. As
 * {@link revealOffset}, but the room is kept only from the edge they cover: a
 * point by an edge of the map that nothing covers is left where it is.
 */
export function uncoverOffset(
  point: { readonly x: number; readonly y: number },
  geometry: RevealGeometry,
): { readonly dx: number; readonly dy: number } | null {
  return offsetIntoFree(point, geometry, (covered) =>
    covered > 0 ? REVEAL_CLEARANCE : 0,
  );
}

/**
 * The pan that puts a point in the middle of the free part of the map, or `null`
 * where it is already far enough inside it.
 * @param roomBy - The room to keep from a side of the free part, given how much
 *   of the map is covered on that side. A free part too small for it keeps none.
 */
function offsetIntoFree(
  point: { readonly x: number; readonly y: number },
  geometry: RevealGeometry,
  roomBy: (coveredPx: number) => number,
): { readonly dx: number; readonly dy: number } | null {
  const padding = coveredPadding(geometry);
  if (!padding) {
    return null;
  }
  const { width, height } = geometry.viewport;
  const free = {
    left: padding.left,
    top: padding.top,
    right: width - padding.right,
    bottom: height - padding.bottom,
  };
  const roomy =
    free.right - free.left > 2 * REVEAL_CLEARANCE &&
    free.bottom - free.top > 2 * REVEAL_CLEARANCE;
  const room = (coveredPx: number) => (roomy ? roomBy(coveredPx) : 0);
  const inside =
    point.x >= free.left + room(padding.left) &&
    point.x <= free.right - room(padding.right) &&
    point.y >= free.top + room(padding.top) &&
    point.y <= free.bottom - room(padding.bottom);
  if (inside) {
    return null;
  }
  return {
    dx: point.x - (free.left + free.right) / 2,
    dy: point.y - (free.top + free.bottom) / 2,
  };
}

/**
 * How much of the map's bottom the sheet (at {@link REVEAL_DETENT}) or the
 * bottom-center slot (the Draw toolbar and any status lines above it) covers,
 * whichever is more: the slot floats over the map in the side panel layout,
 * and rides above the sheet in the sheet layout.
 */
function coveredBottom(
  geometry: RevealGeometry,
  covered: Padding | null,
): number {
  const { toolbarTop, viewport } = geometry;
  const underToolbar =
    toolbarTop == null ? 0 : Math.max(0, viewport.height - toolbarTop);
  return Math.max(covered?.bottom ?? 0, underToolbar);
}

/** The room a fit keeps beyond a measured edge: the larger of the fixed room and the measured edge with its gap. */
function clearOf(
  fixed: number,
  measuredEdge: number | null | undefined,
): number {
  return measuredEdge == null
    ? fixed
    : Math.max(fixed, measuredEdge + FIT_MEASURED_GAP_PX);
}

/** The padding of a fit, from the geometry as it stands. */
function paddingFor(geometry: RevealGeometry): Padding {
  const covered = coveredPadding(geometry);
  const rtl = geometry.direction === "rtl";
  const endRoom = clearOf(FIT_CLEARANCE_END_PX, geometry.endStackEdge);
  return {
    top:
      (covered?.top ?? 0) +
      clearOf(FIT_CLEARANCE_TOP_PX, geometry.topStartBottom),
    right: (covered?.right ?? 0) + (rtl ? FIT_CLEARANCE_PX : endRoom),
    bottom: coveredBottom(geometry, covered) + FIT_CLEARANCE_PX,
    left: (covered?.left ?? 0) + (rtl ? endRoom : FIT_CLEARANCE_PX),
  };
}

/**
 * A side's padding when the measured one would leave too little of the map:
 * the most that still leaves `least` of it, but never less than the fixed
 * room.
 */
function shrunk(
  measured: number,
  fixed: number,
  size: number,
  other: number,
): number {
  const least = 2 * REVEAL_CLEARANCE;
  return Math.max(fixed, Math.min(measured, size - least - other));
}

/**
 * Fit padding that keeps a result clear of the sheet (at {@link REVEAL_DETENT})
 * or the side panel, of the bottom-center slot (the Draw toolbar), and of the
 * search pill, the bar under it and the end stack, so a route or imported
 * shapes are drawn where they can be seen. Where the chrome has measured the
 * pill, bar and stack (a larger text size makes them bigger), the larger of
 * the measured edge and the fixed room is kept on each axis. Where the two
 * sides of an axis would leave less than 128 px of the map, the pill, bar or
 * stack side gives up room, down to the fixed room, and the sheet, panel and
 * toolbar side keeps its own. So at the smallest screens with the largest text
 * a result can still run under the bar, which is a limit of the room.
 */
export function fitPadding(geometry: RevealGeometry): Padding {
  const measured = paddingFor(geometry);
  const fixed = paddingFor({
    ...geometry,
    topStartBottom: null,
    endStackEdge: null,
  });
  const { width, height } = geometry.viewport;
  const rtl = geometry.direction === "rtl";
  const top = shrunk(measured.top, fixed.top, height, measured.bottom);
  const endSide = rtl ? "left" : "right";
  const startSide = rtl ? "right" : "left";
  const end = shrunk(
    measured[endSide],
    fixed[endSide],
    width,
    measured[startSide],
  );
  return {
    ...measured,
    top,
    [endSide]: end,
  };
}

/**
 * Fits the map to a box, as a route or imported shapes are shown: clear of the
 * sheet or side panel and of the search pill and the end stack, and no closer
 * than {@link FIT_MAX_ZOOM}, so a single point keeps its surroundings.
 */
export function fitClearOfChrome(
  map: Pick<RevealMap, "fitBounds">,
  bounds: Bounds,
  geometry: RevealGeometry,
): void {
  map.fitBounds(bounds, {
    maxZoom: FIT_MAX_ZOOM,
    padding: fitPadding(geometry),
  });
}

/**
 * The closest "Show on map" zooms out to: far enough to see the region.
 *
 * @internal
 */
export const SHOW_ON_MAP_MIN_ZOOM = 5;

/** Half the side, in meters, of the box "Show on map" fits around a point. Small enough that the fit always ends at the zoom cap. */
const SHOW_ON_MAP_RADIUS_METERS = 50;

/** What showing something clear of the chrome asks of the map. */
export type RevealMap = Pick<
  MapAdapter,
  "fitBounds" | "getView" | "panBy" | "project" | "setView" | "unproject"
>;

/** What {@link tappedCard} reads of the layers state. */
export type TapState = Pick<
  DataLayers,
  "choices" | "focusPending" | "selected"
>;

/**
 * What a tap on the map asks the section to bring up: the selected feature's
 * card, which wins over the list it was opened from, or the list of what the
 * tap found. Null when no tap is waiting or there is nothing to show, and
 * while the side panel has not yet said where it ends, so the point is not
 * moved to a place the panel may cover.
 */
export function tappedCard(
  { focusPending, selected, choices }: TapState,
  { layout, panelEdge }: RevealGeometry,
): "card" | "choices" | null {
  if (!focusPending || (layout === "panel" && panelEdge === null)) {
    return null;
  }
  if (selected) {
    return "card";
  }
  return choices ? "choices" : null;
}

/** Scrolls an element to the top of what scrolls it, at once for a person who prefers reduced motion. */
export function scrollToTop(
  element: Element | null,
  reducedMotion: boolean,
): void {
  element?.scrollIntoView?.({
    block: "start",
    behavior: reducedMotion ? "auto" : "smooth",
  });
}

/** How far a pixel may come back from where it started and still be on the world, in pixels. */
const SAME_PIXEL_PX = 1;

/**
 * The pixel a place is drawn at: on a flat map, on the copy of the world
 * nearest the view center, so one across the antimeridian is the short way off.
 */
export function pixelOf(
  map: Pick<MapAdapter, "getView" | "project">,
  { lat, lng }: LatLng,
): PixelPoint {
  return map.project({
    lat,
    lng: nearestLongitude(lng, map.getView().center.lng),
  });
}

/**
 * The place under a pixel, or null where the pixel is beside the world, as
 * round a globe zoomed far out: the engine then answers with a place at the
 * world's edge, which is not drawn under that pixel.
 */
export function placeAt(
  map: Pick<MapAdapter, "getView" | "project" | "unproject">,
  pixel: PixelPoint,
): LatLng | null {
  const place = map.unproject(pixel);
  const back = pixelOf(map, place);
  return Math.hypot(back.x - pixel.x, back.y - pixel.y) <= SAME_PIXEL_PX
    ? place
    : null;
}

/** Pans so a point is not hidden by the sheet or side panel; one that shows is left where it is. */
export function revealPoint(
  map: RevealMap,
  position: LatLng,
  geometry: RevealGeometry,
): void {
  const offset = revealOffset(map.project(position), geometry);
  if (offset) {
    map.panBy(offset.dx, offset.dy);
  }
}

/** Whether a box has any width or height, so a single point is not fitted as a shape. */
function hasExtent(bounds: Bounds): boolean {
  return bounds.east > bounds.west || bounds.north > bounds.south;
}

/** Centers a point in what the sheet or side panel leaves free, no further out than {@link SHOW_ON_MAP_MIN_ZOOM}. */
function centerOn(
  map: RevealMap,
  position: LatLng,
  geometry: RevealGeometry,
): void {
  const zoom = Math.max(map.getView().zoom, SHOW_ON_MAP_MIN_ZOOM);
  const padding = coveredPadding(geometry);
  if (!padding) {
    map.setView({ center: position, zoom });
    return;
  }
  // A fit with padding centers the point in what the sheet leaves free.
  map.fitBounds(boundsAroundPoint(position, SHOW_ON_MAP_RADIUS_METERS), {
    maxZoom: zoom,
    padding,
  });
}

/**
 * What "Show on map" does with the map: a polygon or line is shown whole,
 * clear of the sheet or side panel, and a point is centered in what they leave
 * free. A feature with no coordinates moves nothing.
 */
export function showFeatureOnMap(
  map: RevealMap,
  feature: LayerFeature,
  geometry: RevealGeometry,
): void {
  const bounds = featureBounds(feature);
  if (bounds && hasExtent(bounds)) {
    map.fitBounds(bounds, { padding: fitPadding(geometry) });
    return;
  }
  const position = featurePosition(feature);
  if (position) {
    centerOn(map, position, geometry);
  }
}
