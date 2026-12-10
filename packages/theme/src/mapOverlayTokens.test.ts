// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { mapOverlayTokens } from "./mapOverlayTokens";
import { tokens } from "./tokens.css";

describe("mapOverlayTokens", () => {
  it("draws every overlay from the colour tokens", () => {
    const colours = new Set(Object.values(tokens.color));
    for (const [name, reference] of Object.entries(mapOverlayTokens)) {
      expect(colours.has(reference), name).toBe(true);
    }
  });

  it("keeps the line, fill and accuracy roles distinct from each other", () => {
    expect(mapOverlayTokens.measureFill).not.toBe(mapOverlayTokens.measureLine);
    expect(mapOverlayTokens.accuracyFill).not.toBe(
      mapOverlayTokens.accuracyStroke,
    );
    expect(mapOverlayTokens.drawFill).not.toBe(mapOverlayTokens.drawLine);
    expect(mapOverlayTokens.selectionFill).not.toBe(mapOverlayTokens.selection);
  });

  it("draws drawing, measurement and selection in their own map roles", () => {
    expect(mapOverlayTokens.drawLine).toBe(tokens.color.mapDrawLine);
    expect(mapOverlayTokens.drawFill).toBe(tokens.color.mapDrawFill);
    expect(mapOverlayTokens.measureLine).toBe(tokens.color.mapMeasureLine);
    expect(mapOverlayTokens.measureFill).toBe(tokens.color.mapMeasureFill);
    expect(mapOverlayTokens.selection).toBe(tokens.color.mapSelection);
    expect(mapOverlayTokens.selectionFill).toBe(tokens.color.mapSelectionFill);
  });

  it("leaves the route out: the engine draws it from hex", () => {
    const references = new Set<string>(Object.values(mapOverlayTokens));
    expect(references.has(tokens.color.mapRoute)).toBe(false);
    expect(references.has(tokens.color.mapRouteCasing)).toBe(false);
  });
});
