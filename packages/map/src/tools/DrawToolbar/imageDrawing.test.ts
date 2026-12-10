// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { DrawShape } from "@mapcairn/core";
import { parseColour, toHex, tokenValues } from "@mapcairn/theme";
import { describe, expect, it } from "vitest";
import { drawingForImage } from "./imageDrawing";

const shape: DrawShape = {
  id: "s",
  kind: "line",
  label: "Line 1",
  done: true,
  vertices: [
    { lat: 0, lng: 0 },
    { lat: 1, lng: 1 },
  ],
};

describe("drawingForImage", () => {
  it("is undefined when there is nothing to draw", () => {
    expect(drawingForImage([])).toBeUndefined();
  });

  it("carries the marks and two hex colours", () => {
    const drawing = drawingForImage([shape]);
    expect(drawing?.marks).toHaveLength(1);
    expect(drawing?.colour).toMatch(/^#[0-9a-f]{6}$/i);
    expect(drawing?.halo).toMatch(/^#[0-9a-f]{6}$/i);
    expect(drawing?.colour).not.toBe(drawing?.halo);
  });

  it("draws the shapes in the light theme's draw ink, as the map does", () => {
    const light = tokenValues.themeValues.light.colour;
    expect(drawingForImage([shape])?.colour).toBe(
      toHex(parseColour(light.mapDrawLine)),
    );
  });
});
