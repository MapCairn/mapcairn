// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { mapOverlayTokens } from "./mapOverlayTokens";
import { tokens } from "./tokens.css";

describe("mapOverlayTokens", () => {
  it("draws every overlay from the colour tokens", () => {
    const colours = new Set(Object.values(tokens.colour));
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
    expect(mapOverlayTokens.drawLine).toBe(tokens.colour.mapDrawLine);
    expect(mapOverlayTokens.drawFill).toBe(tokens.colour.mapDrawFill);
    expect(mapOverlayTokens.measureLine).toBe(tokens.colour.mapMeasureLine);
    expect(mapOverlayTokens.measureFill).toBe(tokens.colour.mapMeasureFill);
    expect(mapOverlayTokens.selection).toBe(tokens.colour.mapSelection);
    expect(mapOverlayTokens.selectionFill).toBe(tokens.colour.mapSelectionFill);
  });

  it("leaves the route out: the engine draws it from hex", () => {
    const references = new Set<string>(Object.values(mapOverlayTokens));
    expect(references.has(tokens.colour.mapRoute)).toBe(false);
    expect(references.has(tokens.colour.mapRouteCasing)).toBe(false);
  });
});
