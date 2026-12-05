// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import type { DrawView } from "../../tools/DrawToolbar";
import { shapesPart } from "./shapesPart";

const DRAW = {} as DrawView;
const REST = {
  units: "metric",
  canImport: true,
  canCopyLink: false,
  map: null,
  geometry: {
    layout: "sheet",
    viewport: { width: 400, height: 800 },
    panelEdge: null,
  },
} as const;

describe("the Shapes part", () => {
  it("is nothing without the drawing", () => {
    expect(shapesPart({ ...REST, draw: undefined })).toBeUndefined();
  });

  it("is what it is given, with the drawing", () => {
    expect(shapesPart({ ...REST, draw: DRAW })).toEqual({
      ...REST,
      draw: DRAW,
    });
  });
});
