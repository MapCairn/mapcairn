// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

import { describe, expect, it } from "vitest";
import {
  ENGINE_ZOOM_OFFSET,
  toEngineZoom,
  toNormalisedZoom,
} from "./engineZoom";

describe("zoom normalisation", () => {
  it("subtracts one for MapLibre because its zoom counts 512 px tiles", () => {
    expect(ENGINE_ZOOM_OFFSET).toBe(-1);
    expect(toEngineZoom(10)).toBe(9);
    expect(toNormalisedZoom(9)).toBe(10);
  });

  it("round-trips", () => {
    for (const zoom of [0, 3.25, 11, 18.5]) {
      expect(toNormalisedZoom(toEngineZoom(zoom))).toBe(zoom);
    }
  });
});
