// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { ExpressionSpecification } from "maplibre-gl";
import type { EngineLayer } from "./shapeLayers";

/** The engine paint properties that hold a layer's opacity. */
type OpacityProperty =
  | "raster-opacity"
  | "line-opacity"
  | "heatmap-opacity"
  | "icon-opacity"
  | "text-opacity"
  | "fill-opacity";

/** An engine paint property and the value to give it. */
export type PaintChange = readonly [
  property: OpacityProperty,
  value: number | ExpressionSpecification,
];

/**
 * The paint changes that draw one engine layer at `opacity`, from 0 to 1, on
 * top of the look it was planned with. The engine has no opacity for a whole
 * layer, so each type has its own property: a symbol layer's icon and text, a
 * fill's own opacity multiplied in (a translucent fill stays translucent).
 * A layer of a type with none is left alone.
 */
export function opacityPaint(
  layer: EngineLayer,
  opacity: number,
): readonly PaintChange[] {
  switch (layer.type) {
    case "raster":
      return [["raster-opacity", opacity]];
    case "line":
      return [["line-opacity", opacity]];
    case "heatmap":
      return [["heatmap-opacity", opacity]];
    case "symbol":
      return [
        ["icon-opacity", opacity],
        ["text-opacity", opacity],
      ];
    case "fill": {
      const own = (
        layer.paint as
          | Record<string, number | ExpressionSpecification>
          | undefined
      )?.["fill-opacity"];
      return [
        ["fill-opacity", own === undefined ? opacity : ["*", opacity, own]],
      ];
    }
    default:
      return [];
  }
}
