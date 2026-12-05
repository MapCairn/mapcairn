// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { DrawView } from "../../tools/DrawToolbar";
import type { ShapesInputs } from "./shapesBinding";

/**
 * What the Shapes section is drawn from, as its caller holds it. Without the
 * drawing (`draw`) there is no part.
 */
export interface ShapesPartValues extends Omit<ShapesInputs, "draw"> {
  /** The drawing, from `createDrawReader`. */
  readonly draw: DrawView | undefined;
}

/** What the Shapes section is drawn from, for the drawing in `values`, or nothing without one. */
export function shapesPart({
  draw,
  ...rest
}: ShapesPartValues): ShapesInputs | undefined {
  return draw && { ...rest, draw };
}
