// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMessageCatalogue, MAX_SAVED_FEATURES } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { saveFeaturesContent } from "./saveFeaturesContent";

describe("saveFeaturesContent", () => {
  it("looks each word up by its own key, with the layer's name and the cap as parameters", () => {
    const catalogue = new FakeMessageCatalogue({
      overrides: {
        "layers.save.group": "group {name}",
        "layers.save.note": "note {max}",
        "layers.save.geojson": "geojson-label",
        "layers.save.csv": "csv-label",
      },
    });

    expect(saveFeaturesContent(catalogue, "Sample points")).toEqual({
      group: "group Sample points",
      note: `note ${MAX_SAVED_FEATURES.toLocaleString("en-GB")}`,
      geojson: "geojson-label",
      csv: "csv-label",
    });
    expect(catalogue.calls).toEqual(
      expect.arrayContaining([
        { key: "layers.save.group", params: { name: "Sample points" } },
        { key: "layers.save.note", params: { max: MAX_SAVED_FEATURES } },
        { key: "layers.save.geojson", params: {} },
        { key: "layers.save.csv", params: {} },
      ]),
    );
  });

  it("says what the buttons save, in English by default", () => {
    const content = saveFeaturesContent(
      new FakeMessageCatalogue(),
      "Sample points",
    );

    expect(content.group).toContain("Sample points");
    expect(content.note).toContain(MAX_SAVED_FEATURES.toLocaleString("en-GB"));
  });
});
