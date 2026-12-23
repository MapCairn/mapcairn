// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type DrawShape,
  imageMarksFor,
  type MapImageDrawing,
} from "@mapcairn/core";
import { parseColor, toHex, tokenValues } from "@mapcairn/theme";

/**
 * The shapes as a drawing for a saved map image, in the light theme's draw ink
 * and halo, whatever theme is showing: the white halo under them shows on
 * every basemap, light or dark, so the image reads the same everywhere.
 * Undefined when there is nothing to draw, so the image is the map alone.
 *
 * @internal
 */
export function drawingForImage(
  shapes: readonly DrawShape[],
): MapImageDrawing | undefined {
  const marks = imageMarksFor(shapes);
  if (marks.length === 0) {
    return undefined;
  }
  const colors = tokenValues.themeValues.light.color;
  return {
    color: toHex(parseColor(colors.mapDrawLine)),
    halo: toHex(parseColor(colors.mapHalo)),
    marks,
  };
}
