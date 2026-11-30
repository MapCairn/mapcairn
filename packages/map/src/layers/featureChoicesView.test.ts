// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  FakeMessageCatalogue,
  SAMPLE_ALERT_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  CHOICE_GLYPH_MAX_RADIUS,
  type FeatureChoicesInput,
  featureChoicesView,
} from "./featureChoicesView";
import type { DataLayerState } from "./useDataLayers";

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
  it("counts the features in the heading, by the catalogue's plural", () => {
    expect(featureChoicesView(input()).heading).toBe(
      messages.plural("layers.choices.heading", { count: 2 }),
    );
    expect(
      featureChoicesView(input({ choices: input().choices.slice(0, 1) }))
        .heading,
    ).toBe(messages.plural("layers.choices.heading", { count: 1 }));
  });

  it("looks up each word by its own key, and the heading by its plural with the count", () => {
    const words = new FakeMessageCatalogue({
      overrides: {
        "layers.choices.heading": "heading-word",
        "layers.choices.close": "close-word",
        "layers.choices.hint": "hint-word",
        "layers.choices.openDetails": "open-word",
      },
    });

    const view = featureChoicesView(input({ messages: words }));

    expect(view).toMatchObject({
      heading: "heading-word",
      close: "close-word",
      hint: "hint-word",
      openDetails: "open-word",
    });
    expect(words.calls).toContainEqual({
      key: "layers.choices.heading",
      params: { count: 2 },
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
