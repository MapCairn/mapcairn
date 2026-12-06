// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  FakeMessageCatalogue,
  SAMPLE_ALERT_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import type { DataLayerState } from "./dataLayers";
import {
  CHOICE_GLYPH_MAX_RADIUS,
  type FeatureChoicesInput,
  featureChoicesView,
} from "./featureChoicesView";

const NOW = Date.UTC(2026, 10, 9, 12);
const messages = new FakeMessageCatalogue();

const alertLayer = { definition: SAMPLE_ALERT_LAYER } as DataLayerState;
const identifyLayer = { definition: SAMPLE_IDENTIFY_LAYER } as DataLayerState;

function input(overrides: Partial<FeatureChoicesInput> = {}) {
  return {
    choices: [
      {
        layer: alertLayer,
        feature: samplePoint("a", { title: "Alert A", level: "Red" }),
      },
      {
        layer: identifyLayer,
        feature: samplePoint("b", { title: "Gauge 5" }),
      },
    ],
    formatters: createFormatterRegistry(),
    messages,
    now: NOW,
    ...overrides,
  } satisfies FeatureChoicesInput;
}

describe("featureChoicesView", () => {
  it("looks up each word by its own key", () => {
    const words = new FakeMessageCatalogue({
      overrides: {
        "layers.choices.hint": "hint-word",
        "layers.choices.openDetails": "open-word",
      },
    });

    const view = featureChoicesView(input({ messages: words }));

    expect(view).toMatchObject({
      hint: "hint-word",
      openDetails: "open-word",
    });
  });

  it("gives each row its title, its layer's name and a key from the layer and the feature", () => {
    const { rows } = featureChoicesView(input());

    expect(rows.map((row) => row.title)).toEqual(["Alert A", "Gauge 5"]);
    expect(rows.map((row) => row.layerName)).toEqual([
      "Sample alerts",
      SAMPLE_IDENTIFY_LAYER.name,
    ]);
    expect(new Set(rows.map((row) => row.key)).size).toBe(2);
    expect(rows[0]?.key).toBe(`${SAMPLE_ALERT_LAYER.id}\u0000a`);
  });

  it("gives a feed's row a glyph no larger than the row can hold, and a tap-found feature none", () => {
    const { rows } = featureChoicesView(input());

    expect(rows[0]?.glyph).toMatchObject({ kind: "marker" });
    if (rows[0]?.glyph?.kind !== "marker") {
      throw new Error("Expected a marker.");
    }
    expect(rows[0].glyph.radius).toBeLessThanOrEqual(CHOICE_GLYPH_MAX_RADIUS);
    expect(CHOICE_GLYPH_MAX_RADIUS).toBe(8);
    expect(rows[1]?.glyph).toBeNull();
  });

  it("keeps two features with the same id in different layers apart", () => {
    const { rows } = featureChoicesView(
      input({
        choices: [
          { layer: alertLayer, feature: samplePoint("same") },
          { layer: identifyLayer, feature: samplePoint("same") },
        ],
      }),
    );

    expect(rows[0]?.key).not.toBe(rows[1]?.key);
  });
});
