// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  DEFAULT_MARKER_RADIUS,
  defaultControlValues,
  FakeMessageCatalogue,
  type LayerDefinition,
  SAMPLE_ALERT_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_HEATMAP_LAYER,
  SAMPLE_TILE_LAYER,
  SAMPLE_TIME_LAYER,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { MAP_KEY_STRIP_LIMIT, mapKeyContent } from "./mapKeyContent";
import type { DataLayerState } from "./useDataLayers";

const NOW = Date.UTC(2026, 10, 9, 12);
const TIMED_LAYER: LayerDefinition = {
  ...SAMPLE_TIME_LAYER,
  legend: [{ label: "Heavy rain", colour: "ordinal-5" }],
};

function state(definition: LayerDefinition, enabled = true): DataLayerState {
  return {
    definition,
    enabled,
    controls: defaultControlValues(definition, NOW),
    status: { kind: enabled ? "on" : "off" },
    features: [],
    sortId: "",
    sorted: [],
  };
}

describe("mapKeyContent", () => {
  it("is nothing while no layer that is on has a key", () => {
    const catalogue = new FakeMessageCatalogue();

    expect(mapKeyContent([], catalogue)).toBeNull();
    expect(
      mapKeyContent([state(SAMPLE_FEED_LAYER, false)], catalogue),
    ).toBeNull();
    expect(mapKeyContent([state(SAMPLE_TILE_LAYER)], catalogue)).toBeNull();
  });

  it("looks up its words by key, with the layer count as a plural parameter", () => {
    const catalogue = new FakeMessageCatalogue({
      language: "af",
      overrides: {
        "layers.key.title": "Kaartlegende",
        "layers.key.toggle": "Legende, {count} laag|Legende, {count} lae",
        "layers.key.chip": "Leg., {count} laag|Leg., {count} lae",
        "layers.key.scrolling": "Laaglegendes",
        "layers.key.nameKey": "{name}-legende",
      },
    });

    const content = mapKeyContent(
      [state(SAMPLE_FEED_LAYER), state(SAMPLE_ALERT_LAYER)],
      catalogue,
    );

    expect(content).toMatchObject({
      title: "Kaartlegende",
      toggleLabel: "Legende, 2 lae",
      chipText: "Leg., 2 lae",
      scrollingLabel: "Laaglegendes",
    });
    expect(content?.blocks[0]?.label).toBe(`${SAMPLE_FEED_LAYER.name}-legende`);
    expect(catalogue.calls).toContainEqual({
      key: "layers.key.toggle",
      params: { count: 2 },
    });
  });

  it("counts one layer in the singular", () => {
    const content = mapKeyContent(
      [state(SAMPLE_FEED_LAYER)],
      new FakeMessageCatalogue(),
    );

    expect(content?.toggleLabel).toBe("Key, 1 layer");
    expect(content?.chipText).toBe("Key, 1 layer");
  });

  it("has a block for each layer, with its name, key name and rows", () => {
    const content = mapKeyContent(
      [
        state(SAMPLE_FEED_LAYER),
        state(SAMPLE_TILE_LAYER),
        state(SAMPLE_HEATMAP_LAYER),
      ],
      new FakeMessageCatalogue(),
    );

    expect(
      content?.blocks.map(({ id, name, label }) => [id, name, label]),
    ).toEqual([
      [
        SAMPLE_FEED_LAYER.id,
        SAMPLE_FEED_LAYER.name,
        `${SAMPLE_FEED_LAYER.name} key`,
      ],
      [
        SAMPLE_HEATMAP_LAYER.id,
        SAMPLE_HEATMAP_LAYER.name,
        `${SAMPLE_HEATMAP_LAYER.name} key`,
      ],
    ]);
    expect(content?.blocks[0]?.entries.map((entry) => entry.label)).toEqual([
      "Below 3",
      "3 to 5",
      "5 and above",
    ]);
  });

  it("says in words which time a layer is set to, and says nothing for one with no time", () => {
    const content = mapKeyContent(
      [state(TIMED_LAYER), state(SAMPLE_FEED_LAYER)],
      new FakeMessageCatalogue(),
    );

    expect(content?.blocks[0]?.when).toMatch(
      /^Showing \d\d:\d\d UTC on \d+ \w+ \d{4}$/,
    );
    expect(content?.blocks[1]?.when).toBeNull();
  });

  it("strips the first row of the first layers only, and the count says the rest", () => {
    const content = mapKeyContent(
      [
        state(SAMPLE_FEED_LAYER),
        state(SAMPLE_ALERT_LAYER),
        state(SAMPLE_HEATMAP_LAYER),
        state(TIMED_LAYER),
      ],
      new FakeMessageCatalogue(),
    );

    expect(MAP_KEY_STRIP_LIMIT).toBe(3);
    expect(content?.strip.map((entry) => entry.label)).toEqual(
      content?.blocks.slice(0, 3).map((block) => block.entries[0].label),
    );
    expect(content?.toggleLabel).toBe("Key, 4 layers");
  });

  it("draws a large marker in the strip no larger than the default", () => {
    const large = DEFAULT_MARKER_RADIUS * 3;
    const sized: LayerDefinition = {
      ...SAMPLE_FEED_LAYER,
      style: {
        ...SAMPLE_FEED_LAYER.style,
        size: {
          field: "value",
          stops: [
            [0, large],
            [3, large],
            [5, large],
          ],
          labels: ["Below 3", "3 to 5", "5 and above"],
        },
      },
    };

    const content = mapKeyContent([state(sized)], new FakeMessageCatalogue());

    expect(content?.blocks[0]?.entries[0].radius).toBe(large);
    expect(content?.strip[0]?.radius).toBe(DEFAULT_MARKER_RADIUS);
  });
});
