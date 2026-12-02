// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  SAMPLE_AREA_LAYER,
  type ShapeStyle,
  type VectorShapeLayer,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";

describe("public vector shape types", () => {
  it("accepts ShapeStyle while rejecting keyed vector labels", () => {
    const shapeStyle: ShapeStyle = SAMPLE_AREA_LAYER.style;
    const vectorShapeLayer: VectorShapeLayer = {
      sourceLayer: "water",
      style: shapeStyle,
    };
    const keyedVectorStyle: VectorShapeLayer["style"] = {
      ...shapeStyle,
      label: {
        // @ts-expect-error Vector-tile labels accept only raw property templates.
        template: { key: "vector.name", text: "{name}" },
      },
    };

    expect(vectorShapeLayer.style).toBe(shapeStyle);
    expect(keyedVectorStyle.label).toBeDefined();
  });
});
