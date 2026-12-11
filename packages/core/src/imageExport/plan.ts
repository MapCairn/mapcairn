// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { wrapLongitude } from "../globe/longitude";
import { MapImageExportError } from "../ports/errors";
import type { Bounds, LatLng, ViewState } from "../ports/geometry";
import type {
  MapImageOptions,
  MapImageSize,
  MapImageView,
  MapProjection,
} from "../ports/map";
import { MAX_MERCATOR_LATITUDE } from "../zoom/zoom";

/** The furthest a longitude can be from the prime meridian. */
const MAX_LONGITUDE_DEGREES = 180;

/** The widest a box can be: all the way round the world. */
const FULL_WORLD_DEGREES = 360;

/**
 * The most image pixels on one side. It is the limit the engine is asked to
 * allow, and a smaller GPU limit is reported as `too-large` rather than
 * silently lowering the size.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export const MAX_IMAGE_SIDE_PX = 8192;

/**
 * The most pixels in one image, 4096 by 4096. A canvas has to hold the map as
 * four bytes a pixel, twice (the engine's and the copy), and Safari refuses a
 * canvas of more than this many pixels.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export const MAX_IMAGE_PIXELS = 16_777_216;

/**
 * The pixel ratio of a requested image that names none, so its size does not depend on the device.
 *
 * @internal
 */
export const DEFAULT_IMAGE_PIXEL_RATIO = 1;

/**
 * The map on screen, which a request falls back to where it names no size or view.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface VisibleMap {
  /** The map's size in CSS pixels. */
  readonly size: MapImageSize;
  /** The view the map shows. */
  readonly view: ViewState;
}

/**
 * A request with every default filled in and its size checked.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface RequestedImage {
  /** The map's size in CSS pixels. */
  readonly size: MapImageSize;
  /** How many image pixels there are for each CSS pixel. */
  readonly pixelRatio: number;
  /** The view the image shows. */
  readonly view: MapImageView;
  /** The image's width in pixels, as the engine rounds it. */
  readonly pixelWidth: number;
  /** The image's height in pixels, as the engine rounds it. */
  readonly pixelHeight: number;
}

/**
 * Works out what a request for an image asks for, so every adapter refuses
 * the same requests: the map on screen as it is gives `undefined`, and
 * anything with a size, a pixel ratio or a view gives the request in full.
 *
 * The CSS size is rounded to whole pixels, because MapLibre draws a canvas of
 * `round(ratio * floor(width))` pixels from a container's width, and the
 * rounded size is the one returned. A box has its west below its east, and one
 * across the antimeridian is in the short form, with its east past 180.
 * @throws MapImageExportError of kind `invalid` for a size, ratio or view that
 *   is not a finite, positive or on-planet number (latitudes within the Web
 *   Mercator limit, longitudes within -180 to 180, except the east of a box
 *   across the antimeridian, which may be up to 360 degrees past its west),
 *   or leaves under one pixel, or for a key entry whose colour is not a hex
 *   colour (checked for the map as it is too), and of kind `too-large` for an image over
 *   {@link MAX_IMAGE_SIDE_PX} on a side or {@link MAX_IMAGE_PIXELS} in all. It
 *   throws before any engine work.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export function planRequestedImage(
  options: MapImageOptions,
  visible: VisibleMap,
): RequestedImage | undefined {
  const { size, pixelRatio, view } = options;
  checkLegendColours(options.legend);
  if (size === undefined && pixelRatio === undefined && view === undefined) {
    return undefined;
  }
  const request = {
    size: size ?? visible.size,
    pixelRatio: pixelRatio ?? DEFAULT_IMAGE_PIXEL_RATIO,
    view: view ?? visibleView(visible.view),
  };
  checkValues(request);
  const cssSize = {
    width: Math.round(request.size.width),
    height: Math.round(request.size.height),
  };
  const pixelWidth = Math.round(cssSize.width * request.pixelRatio);
  const pixelHeight = Math.round(cssSize.height * request.pixelRatio);
  if (Math.min(cssSize.width, cssSize.height, pixelWidth, pixelHeight) < 1) {
    throw new MapImageExportError(
      "invalid",
      "The image would have less than one pixel on a side.",
    );
  }
  checkLimits(pixelWidth, pixelHeight);
  return { ...request, size: cssSize, pixelWidth, pixelHeight };
}

/** Three or six hex digits after a hash, the forms a canvas and the exporter's colour maths accept. */
const HEX_COLOUR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * Refuses a key with a swatch colour that is not a hex colour, which a canvas
 * would otherwise ignore and draw in whatever colour it had before.
 * @throws MapImageExportError of kind `invalid`.
 */
function checkLegendColours(legend: MapImageOptions["legend"]): void {
  for (const { colour } of legend?.entries ?? []) {
    if (!HEX_COLOUR.test(colour)) {
      throw new MapImageExportError(
        "invalid",
        "A key's colour must be a hex colour such as #1a73c8.",
      );
    }
  }
}

/**
 * Refuses a box view on a globe, which no adapter can frame reliably yet: the
 * camera that fits a box is a flat one, and once the projection is a sphere
 * the box can lie beyond what the sphere shows. A centre and zoom is drawn on
 * either. A later step may frame a box on a globe.
 * @throws MapImageExportError of kind `invalid`.
 *
 * @internal
 */
export function refuseBoxOnGlobe(
  view: MapImageView,
  projection: MapProjection,
): void {
  if ("bounds" in view && projection === "globe") {
    throw new MapImageExportError(
      "invalid",
      "A box view is not drawn on a globe yet. Give a centre and a zoom.",
    );
  }
}

/**
 * Where the map on screen looks, north-up, with its place brought into the
 * range a request accepts. A globe can look beyond the Web Mercator latitudes,
 * and the engine's own limit is a hair above ours, so the latitude is clamped
 * and the longitude wrapped; the person named no view, so this is not theirs
 * to get wrong.
 */
function visibleView({ center, zoom }: ViewState): MapImageView {
  return {
    center: {
      lat: Math.min(
        MAX_MERCATOR_LATITUDE,
        Math.max(-MAX_MERCATOR_LATITUDE, center.lat),
      ),
      lng: wrapLongitude(center.lng),
    },
    zoom,
  };
}

/** Whether a value is a finite number above zero. */
function isPositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

/** Whether a latitude is finite and within the Web Mercator limit. */
function isLatitude(lat: number): boolean {
  return Number.isFinite(lat) && Math.abs(lat) <= MAX_MERCATOR_LATITUDE;
}

/** Whether a longitude is finite and within -180 to 180 degrees. */
function isLongitude(lng: number): boolean {
  return Number.isFinite(lng) && Math.abs(lng) <= MAX_LONGITUDE_DEGREES;
}

/** Whether a position is a finite place the flat map can draw: within the Web Mercator latitudes and -180 to 180 degrees of longitude. */
function isPlace({ lat, lng }: LatLng): boolean {
  return isLatitude(lat) && isLongitude(lng);
}

/**
 * Whether a box has sides the map can draw: its south below its north, its west
 * within -180 to 180 and its east above its west by no more than a whole
 * world. A box across the antimeridian is in the short form, with its east
 * past 180 (a west of 178.44 and an east of 180.1), as the box that holds
 * a set of points is.
 */
function isBox({ south, west, north, east }: Bounds): boolean {
  return (
    isLatitude(south) &&
    isLatitude(north) &&
    isLongitude(west) &&
    south < north &&
    west < east &&
    east - west <= FULL_WORLD_DEGREES
  );
}

/** Whether a view names a place and a zoom, or a box, that can be drawn. */
function isDrawable(view: MapImageView): boolean {
  return "bounds" in view
    ? isBox(view.bounds)
    : isPlace(view.center) && Number.isFinite(view.zoom);
}

/** Throws `invalid` for a size, ratio or view that cannot be drawn. */
function checkValues(request: {
  readonly size: MapImageSize;
  readonly pixelRatio: number;
  readonly view: MapImageView;
}): void {
  if (!isPositive(request.size.width) || !isPositive(request.size.height)) {
    throw new MapImageExportError(
      "invalid",
      "The image size must be a positive width and height.",
    );
  }
  if (!isPositive(request.pixelRatio)) {
    throw new MapImageExportError(
      "invalid",
      "The pixel ratio must be a number above zero.",
    );
  }
  if (!isDrawable(request.view)) {
    throw new MapImageExportError(
      "invalid",
      "The view must be a box with its south below its north, its west below its east and at most 360 degrees away from it, or a centre and a zoom, within the Web Mercator latitudes and -180 to 180 degrees of longitude.",
    );
  }
}

/** Throws `too-large` for an image over either limit. */
function checkLimits(pixelWidth: number, pixelHeight: number): void {
  const overSide = Math.max(pixelWidth, pixelHeight) > MAX_IMAGE_SIDE_PX;
  if (overSide || pixelWidth * pixelHeight > MAX_IMAGE_PIXELS) {
    throw new MapImageExportError(
      "too-large",
      `The image would be ${pixelWidth} by ${pixelHeight} pixels. At most ${MAX_IMAGE_SIDE_PX} on a side and ${MAX_IMAGE_PIXELS} in all are allowed.`,
    );
  }
}
