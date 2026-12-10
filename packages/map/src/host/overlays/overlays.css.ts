// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { mapOverlayTokens, tokens, zLayer } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** Width of a drawn line. */
const lineWidth = tokens.space.xxs;
/** Width of the halo drawn under a line, so it reads on any basemap. */
const haloWidth = `calc(${tokens.space.xxs} + 2 * ${tokens.focus.innerWidth})`;
/** Width of an outline around a filled shape. */
const outlineWidth = tokens.focus.outerWidth;

/**
 * The private overlays element's layer. It spans the map host and is one of
 * the few components allowed `position: absolute`. It never takes pointer
 * events, so the engine underneath keeps every gesture.
 */
export const layer = style({
  position: "absolute",
  inset: 0,
  zIndex: zLayer("mapOverlay"),
  overflow: "hidden",
  pointerEvents: "none",
});

/** The SVG canvas inside the overlay layer. */
export const canvas = style({
  display: "block",
  width: "100%",
  height: "100%",
  overflow: "visible",
});

const roundStroke = {
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** The dropped pin's body. */
export const pinBody = style({
  fill: mapOverlayTokens.pin,
  stroke: mapOverlayTokens.halo,
  strokeWidth: outlineWidth,
  ...roundStroke,
});

/** The dot in the pin's head. */
export const pinDot = style({
  fill: mapOverlayTokens.halo,
});

/** The halo under a drawn line or the preview edge. */
export const lineHalo = style({
  fill: "none",
  stroke: mapOverlayTokens.halo,
  strokeWidth: haloWidth,
  ...roundStroke,
});

/** A finished shape drawn with the draw tool, in the draw ink. */
export const drawLine = style({
  fill: "none",
  stroke: mapOverlayTokens.drawLine,
  strokeWidth: lineWidth,
  ...roundStroke,
});

/** The dashed edge to the hover point, and the shape still being drawn. */
const dashed = { strokeDasharray: `${tokens.space.xs} ${tokens.space.xs}` };

/** The dashed line to the hover point, not yet committed. */
export const drawPreview = style([drawLine, dashed]);

/** The selected shape, heavier than the others so selection never rests on colour alone. */
export const drawLineSelected = style([
  drawLine,
  { strokeWidth: `calc(${lineWidth} + ${outlineWidth})` },
]);

/** The shape still being drawn: dashed, like the preview edge. */
export const drawDraft = style([drawLine, dashed]);

/** The fill of a finished or unfinished area. Translucent; the outline carries the contrast. */
export const drawFill = style({
  fill: mapOverlayTokens.drawFill,
  stroke: "none",
});

/** A point shape. */
export const drawPoint = style({
  fill: mapOverlayTokens.drawLine,
  stroke: mapOverlayTokens.halo,
  strokeWidth: outlineWidth,
});

/** The selected point shape, with a heavier edge. */
export const drawPointSelected = style([
  drawPoint,
  { strokeWidth: `calc(${outlineWidth} * 2)` },
]);

/** A vertex handle. */
export const drawVertex = style({
  fill: mapOverlayTokens.halo,
  stroke: mapOverlayTokens.drawLine,
  strokeWidth: outlineWidth,
});

/** The selected vertex: larger and filled, so it differs by more than colour. */
export const drawVertexSelected = style({
  fill: mapOverlayTokens.drawLine,
  stroke: mapOverlayTokens.halo,
  strokeWidth: `calc(${outlineWidth} * 2)`,
});

/** A midpoint handle: small and hollow, because pressing it adds a vertex. */
export const drawMidpoint = style([drawVertex, { opacity: 0.85 }]);

/** A circle's radius handle: a square, so it is not mistaken for a vertex. */
export const drawRadiusHandle = style([drawVertex]);

/** The halo under the location accuracy outline. */
export const accuracyHalo = style({
  fill: "none",
  stroke: mapOverlayTokens.halo,
  strokeWidth: haloWidth,
});

/** The location accuracy circle. */
export const accuracy = style({
  fill: mapOverlayTokens.accuracyFill,
  stroke: mapOverlayTokens.accuracyStroke,
  strokeWidth: outlineWidth,
});

/** The halo under the centre crosshair. */
export const crosshairHalo = style({
  stroke: mapOverlayTokens.halo,
  strokeWidth: haloWidth,
  ...roundStroke,
});

/** The centre crosshair, in the measure ink: it marks where the next point or stop goes. */
export const crosshairLine = style({
  stroke: mapOverlayTokens.measureLine,
  strokeWidth: outlineWidth,
  ...roundStroke,
});
