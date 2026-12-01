// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type FeedLayerDefinition,
  featuresToCsv,
  featuresToGeoJsonText,
  MAX_SAVED_FEATURES,
  message,
  SAMPLE_FEED_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { featureFile, saveOutcome } from "./featureFile";

const definition: FeedLayerDefinition = {
  ...SAMPLE_FEED_LAYER,
  id: "sample-points",
  attribution: [
    { text: "Sample provider {year}", url: "https://example.test/terms" },
  ],
  saveFeatures: true,
};
const features = [
  samplePoint("a", { title: "Alpha" }, [10, 20]),
  samplePoint("b", { title: "Beta" }, [30, 40]),
];
const info = {
  layerName: "Sample points",
  credits: ["Sample provider 2026 (https://example.test/terms)"],
  savedOn: "2026-11-25",
};

describe("featureFile", () => {
  it("writes GeoJSON named for the layer and the day, with the credits and the day in it", () => {
    const { file, set } = featureFile(
      definition,
      features,
      "Sample points",
      "2026-11-25",
      "geojson",
    );

    expect(file.filename).toBe("sample-points-2026-11-25.geojson");
    expect(file.mimeType).toBe("application/geo+json");
    expect(file.content).toBe(featuresToGeoJsonText(set.kept, info));
    expect(set.kept).toEqual(features);
  });

  it("writes CSV as UTF-8, named for the layer and the day", () => {
    const { file, set } = featureFile(
      definition,
      features,
      "Sample points",
      "2026-11-25",
      "csv",
    );

    expect(file.filename).toBe("sample-points-2026-11-25.csv");
    expect(file.mimeType).toBe("text/csv;charset=utf-8");
    expect(file.content).toBe(featuresToCsv(set.kept, info));
  });

  it("takes the year of the credits from the day it is saved", () => {
    const { file } = featureFile(
      definition,
      features,
      "Sample points",
      "2031-01-02",
      "geojson",
    );

    expect(file.content).toContain("Sample provider 2031");
    expect(file.content).not.toContain("Sample provider 2026");
  });

  it("holds the first features, in the order they came, when there are more than the cap", () => {
    const many = Array.from({ length: MAX_SAVED_FEATURES + 3 }, (_, index) =>
      samplePoint(`p${index}`, { title: `P${index}` }, [index % 90, 0]),
    );

    const { set } = featureFile(
      definition,
      many,
      "Sample points",
      "2026-11-25",
      "csv",
    );

    expect(set.capped).toBe(true);
    expect(set.total).toBe(MAX_SAVED_FEATURES + 3);
    expect(set.kept).toEqual(many.slice(0, MAX_SAVED_FEATURES));
  });

  it("holds nothing from no features, and is not capped", () => {
    const { set } = featureFile(
      definition,
      [],
      "Sample points",
      "2026-11-25",
      "geojson",
    );

    expect(set).toEqual({ kept: [], total: 0, capped: false });
  });
});

describe("saveOutcome", () => {
  const whole = { kept: features, total: 2, capped: false };

  it("says how many features the file holds, politely, when it is saved", () => {
    expect(
      saveOutcome(true, whole, "Sample points", "sample-points-2026-11-25.csv"),
    ).toEqual({
      said: message("layers.save.done", {
        count: 2,
        name: "Sample points",
        filename: "sample-points-2026-11-25.csv",
      }),
      priority: "polite",
    });
  });

  it("says how many were left out when the cap cut the file", () => {
    const capped = { kept: features, total: 5002, capped: true };

    expect(
      saveOutcome(
        true,
        capped,
        "Sample points",
        "sample-points-2026-11-25.csv",
      ),
    ).toEqual({
      said: message("layers.save.doneCapped", {
        count: 2,
        total: 5002,
        name: "Sample points",
        filename: "sample-points-2026-11-25.csv",
      }),
      priority: "polite",
    });
  });

  it("says the save failed, assertively, when the saver did not save it", () => {
    expect(
      saveOutcome(
        false,
        whole,
        "Sample points",
        "sample-points-2026-11-25.csv",
      ),
    ).toEqual({
      said: message("layers.save.failed", {}),
      priority: "assertive",
    });
  });
});
