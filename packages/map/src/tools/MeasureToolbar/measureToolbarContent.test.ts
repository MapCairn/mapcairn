// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMessageCatalogue } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { measureToolbarContent } from "./measureToolbarContent";

describe("measureToolbarContent", () => {
  it("says every word of the toolbar, with the landmark's name as it was given", () => {
    const content = measureToolbarContent(
      new FakeMessageCatalogue(),
      "Measurement of Hiking",
    );

    expect(content).toEqual({
      landmarkName: "Measurement of Hiking",
      label: "Measure",
      modes: [
        { value: "distance", label: "Distance" },
        { value: "area", label: "Area" },
      ],
      total: "Total",
      addPoint: "Add point at map centre",
      undo: "Undo last point",
      clear: "Clear points",
      done: "Done",
      hint: "Tap the map to add points, or use Add point at map centre.",
    });
  });

  it("looks each word up by its own key, in the catalogue's language", () => {
    const messages = new FakeMessageCatalogue({
      language: "af",
      overrides: {
        "tools.measure.label": "Meet",
        "tools.measure.distance": "Afstand",
        "tools.measure.area": "Oppervlakte",
        "tools.measure.total": "Totaal",
        "tools.addPointAtCentre": "Voeg punt by",
        "tools.measure.undo": "Haal terug",
        "tools.measure.clear": "Vee uit",
        "tools.done": "Klaar",
        "tools.measure.hint": "Wenk",
      },
    });

    const content = measureToolbarContent(messages, "Meting");

    expect(content.label).toBe("Meet");
    expect(content.modes.map((mode) => mode.label)).toEqual([
      "Afstand",
      "Oppervlakte",
    ]);
    expect(content.total).toBe("Totaal");
    expect(content.addPoint).toBe("Voeg punt by");
    expect(content.undo).toBe("Haal terug");
    expect(content.clear).toBe("Vee uit");
    expect(content.done).toBe("Klaar");
    expect(content.hint).toBe("Wenk");
  });
});
