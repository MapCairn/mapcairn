// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapImageLegend, ScaleBar } from "@mapcairn/core";
import { tokenValues } from "@mapcairn/theme";
import { rgbaColour } from "./markerImages";

/** The widest a scale bar is drawn in an exported image, in CSS pixels. */
export const IMAGE_SCALE_BAR_MAX_WIDTH_PX = 100;

/** The size of an exported image's title, in CSS pixels. */
export const IMAGE_TITLE_SIZE_PX = 16;

/** The opacity of the panel behind an exported image's text. */
export const IMAGE_PANEL_OPACITY = 0.8;

/** The size of the text of a scale bar and a key, in CSS pixels. */
const DETAIL_SIZE_PX = 11;

/** The padding around text on a panel, and the margin of a panel, in CSS pixels. */
const PADDING_PX = 4;

/** The thickness of a scale bar, in CSS pixels. */
const BAR_THICKNESS_PX = 3;

/** The border around a key's swatch, in CSS pixels. */
const SWATCH_BORDER_PX = 1;

/** The height of a key's line, as a multiple of its text size. */
const ROW_HEIGHT_RATIO = 1.5;

/** The gap between a key's swatch and its words, as a multiple of the text size. */
const SWATCH_GAP_RATIO = 0.5;

/** The weight of an image's title and of a key's heading. */
const HEADING_WEIGHT = 600;

/** A copy of the map's canvas, and the 2D context it was drawn with. */
export interface DecorationFrame {
  readonly canvas: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D;
}

/** What to draw into an image besides the map, the marks and the credits. */
export interface ImageDecorations {
  /** Drawn along the top edge. Nothing when empty. */
  readonly title?: string;
  /** Drawn at the top left, below the title. Nothing without entries. */
  readonly legend?: MapImageLegend;
  /** Drawn at the bottom left, above the credits. Nothing when it has no width. */
  readonly scaleBar?: ScaleBar;
}

/** The family of the page's own font, which the image's text is drawn in. */
export function pageFontFamily(): string {
  return getComputedStyle(document.body).fontFamily || "sans-serif";
}

/** Sets a font of `size` image pixels in the page's family. */
function setFont(
  context: CanvasRenderingContext2D,
  size: number,
  weight?: number,
): void {
  const prefix = weight ? `${weight} ` : "";
  context.font = `${prefix}${size}px ${pageFontFamily()}`;
}

/** Fills the translucent panel that keeps text readable over the map. */
function fillPanel(
  context: CanvasRenderingContext2D,
  panel: { x: number; y: number; width: number; height: number },
): void {
  context.fillStyle = rgbaColour(
    tokenValues.dataMarker.halo,
    IMAGE_PANEL_OPACITY,
  );
  context.fillRect(panel.x, panel.y, panel.width, panel.height);
}

/**
 * Draws the title on a panel across the top edge, shrunk to fit the image's
 * width. Returns the panel's height, or 0 when there is no title.
 */
function drawTitle(
  { canvas, context }: DecorationFrame,
  title: string | undefined,
  scale: number,
): number {
  const text = title?.trim();
  if (!text) {
    return 0;
  }
  const padding = PADDING_PX * scale;
  let size = IMAGE_TITLE_SIZE_PX * scale;
  setFont(context, size, HEADING_WEIGHT);
  const room = canvas.width - 2 * padding;
  const width = context.measureText(text).width;
  if (width > room && room > 0) {
    size *= room / width;
    setFont(context, size, HEADING_WEIGHT);
  }
  const height = size + 2 * padding;
  fillPanel(context, { x: 0, y: 0, width: canvas.width, height });
  context.fillStyle = tokenValues.dataMarker.edge;
  context.textAlign = "left";
  context.textBaseline = "middle";
  context.fillText(text, padding, height / 2);
  return height;
}

/**
 * Draws the scale bar, its label above it, on a panel at the bottom left with
 * its foot at `bottom`. Returns the panel's top, or `bottom` when nothing is
 * drawn.
 */
function drawScaleBar(
  { context }: DecorationFrame,
  bar: ScaleBar | undefined,
  bottom: number,
  scale: number,
): number {
  if (!bar || !(bar.widthPx > 0)) {
    return bottom;
  }
  const padding = PADDING_PX * scale;
  const size = DETAIL_SIZE_PX * scale;
  const thickness = BAR_THICKNESS_PX * scale;
  const barWidth = bar.widthPx * scale;
  setFont(context, size);
  const labelWidth = context.measureText(bar.label).width;
  const height = 2 * padding + size + thickness;
  const top = bottom - height;
  fillPanel(context, {
    x: 0,
    y: top,
    width: padding * 2 + Math.max(barWidth, labelWidth),
    height,
  });
  context.fillStyle = tokenValues.dataMarker.edge;
  context.textAlign = "left";
  context.textBaseline = "middle";
  context.fillText(bar.label, padding, top + padding + size / 2);
  context.fillRect(padding, bottom - padding - thickness, barWidth, thickness);
  return top;
}

/** One line of a key as it is measured: its words and, for an entry, its swatch colour. */
type KeyLine =
  | { readonly heading: true; readonly words: string }
  | {
      readonly heading: false;
      readonly words: string;
      readonly colour: string;
    };

/** The lines of a key: its heading, when it has one, then its entries. */
function keyLines(legend: MapImageLegend): KeyLine[] {
  const heading = legend.title?.trim();
  const lines: KeyLine[] = heading ? [{ words: heading, heading: true }] : [];
  for (const { label, colour } of legend.entries) {
    lines.push({ words: label, colour, heading: false });
  }
  return lines;
}

/**
 * Draws the key on a panel at the left, between `top` and `bottom`, shrinking
 * it as much as it takes to fit the room and the image's width.
 */
function drawLegend(
  { canvas, context }: DecorationFrame,
  legend: MapImageLegend | undefined,
  room: { top: number; bottom: number },
  scale: number,
): void {
  if (!legend || legend.entries.length === 0) {
    return;
  }
  const lines = keyLines(legend);
  const margin = PADDING_PX * scale;
  const size = DETAIL_SIZE_PX * scale;
  const rowHeight = size * ROW_HEIGHT_RATIO;
  const swatch = size;
  const gap = size * SWATCH_GAP_RATIO;
  const widest = Math.max(
    ...lines.map(({ words, heading }) => {
      setFont(context, size, heading ? HEADING_WEIGHT : undefined);
      return context.measureText(words).width + (heading ? 0 : swatch + gap);
    }),
  );
  const naturalWidth = widest + 2 * margin;
  const naturalHeight = lines.length * rowHeight + 2 * margin;
  const fit = Math.min(
    1,
    (room.bottom - room.top - margin) / naturalHeight,
    (canvas.width - margin) / naturalWidth,
  );
  if (!(fit > 0)) {
    return;
  }
  const unit = size * fit;
  const pad = margin * fit;
  const x = margin;
  const y = room.top + margin;
  fillPanel(context, {
    x,
    y,
    width: naturalWidth * fit,
    height: naturalHeight * fit,
  });
  context.textAlign = "left";
  context.textBaseline = "middle";
  lines.forEach((line, index) => {
    const centre = y + pad + (index + 0.5) * rowHeight * fit;
    const left = x + pad;
    if (line.heading) {
      setFont(context, unit, HEADING_WEIGHT);
      context.fillStyle = tokenValues.dataMarker.edge;
      context.fillText(line.words, left, centre);
      return;
    }
    drawSwatch(
      context,
      line.colour,
      { x: left, y: centre - unit / 2 },
      unit,
      scale * fit,
    );
    setFont(context, unit);
    context.fillStyle = tokenValues.dataMarker.edge;
    context.fillText(line.words, left + unit * (1 + SWATCH_GAP_RATIO), centre);
  });
}

/** Draws a key's swatch: a square of the entry's colour inside a border in the ink colour. */
function drawSwatch(
  context: CanvasRenderingContext2D,
  colour: string,
  at: { x: number; y: number },
  size: number,
  borderScale: number,
): void {
  const border = SWATCH_BORDER_PX * borderScale;
  context.fillStyle = tokenValues.dataMarker.edge;
  context.fillRect(at.x, at.y, size, size);
  context.fillStyle = colour;
  context.fillRect(
    at.x + border,
    at.y + border,
    size - 2 * border,
    size - 2 * border,
  );
}

/**
 * Draws the title, the key and the scale bar onto a copied frame, `scale`
 * image pixels to a CSS pixel. The scale bar sits at the bottom left with its
 * foot `bottomInset` image pixels above the bottom edge (the height of the
 * credit strip, which the decorations never cover), and the key takes the room
 * between the title and the scale bar.
 */
export function drawDecorations(
  frame: DecorationFrame,
  { title, legend, scaleBar }: ImageDecorations,
  scale: number,
  bottomInset: number,
): void {
  const titleBottom = drawTitle(frame, title, scale);
  const barTop = drawScaleBar(
    frame,
    scaleBar,
    frame.canvas.height - bottomInset,
    scale,
  );
  drawLegend(frame, legend, { top: titleBottom, bottom: barTop }, scale);
}
