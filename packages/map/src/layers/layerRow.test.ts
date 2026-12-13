// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  FakeMessageCatalogue,
  type LayerDefinition,
  SAMPLE_ALERT_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_TIME_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { LayerRow, type LayerRowInput } from "./layerRow";
import type { DataLayerState } from "./layerTypes";

const NOW = Date.UTC(2026, 10, 9, 12);
const MINUTE = 60_000;
const messages = new FakeMessageCatalogue();
const formatters = createFormatterRegistry();

function layerOf(
  definition: LayerDefinition,
  more: Partial<DataLayerState> = {},
): DataLayerState {
  const features = more.features ?? [];
  return {
    definition,
    enabled: true,
    controls: {},
    status: { kind: "on" },
    features,
    sortId: "",
    sorted: features,
    ...more,
  };
}

const input = (
  layer: DataLayerState,
  more: Partial<LayerRowInput> = {},
): LayerRowInput => ({
  layer,
  messages,
  online: true,
  formatters,
  now: NOW,
  ...more,
});

const many = Array.from({ length: 55 }, (_, index) => samplePoint(`p${index}`));

describe("LayerRow", () => {
  it("draws the view again when an earlier layer of its group starts or stops saying the same disclaimer", () => {
    const row = new LayerRow();
    const layer = layerOf(SAMPLE_ALERT_LAYER);

    expect(row.view(input(layer)).details?.disclaimer).toBe(
      SAMPLE_ALERT_LAYER.disclaimer,
    );
    expect(
      row.view(input(layer, { repeatsDisclaimer: true })).details?.disclaimer,
    ).toBeNull();
    expect(
      row.view(input(layer, { repeatsDisclaimer: false })).details?.disclaimer,
    ).toBe(SAMPLE_ALERT_LAYER.disclaimer);
  });

  it("is the same view while the layer, the words and the range of its controls stand, however the clock moves", () => {
    const row = new LayerRow();
    const layer = layerOf(SAMPLE_TIME_LAYER, {
      controls: { time: "2026-11-09t0600", opacity: "0.8" },
    });
    const first = row.view(input(layer));

    expect(row.view(input(layer, { now: NOW + MINUTE }))).toBe(first);
    expect(row.view(input(layer, { now: NOW + 20 * MINUTE }))).toBe(first);
    expect(row.view(input(layer, { now: NOW + 30 * MINUTE }))).not.toBe(first);
  });

  it.each([
    ["the layer", { layer: layerOf(SAMPLE_FEED_LAYER) }],
    ["the words", { messages: new FakeMessageCatalogue() }],
    ["the connection", { online: false }],
    ["the formatters", { formatters: createFormatterRegistry() }],
  ])("is a new view when %s changes", (_name, change) => {
    const row = new LayerRow();
    const base = input(layerOf(SAMPLE_FEED_LAYER));
    const first = row.view(base);

    expect(row.view(base)).toBe(first);
    expect(row.view({ ...base, ...change })).not.toBe(first);
  });

  it("shows every row once asked to, and a page again after the layer has been off", () => {
    const row = new LayerRow();
    const layer = layerOf(SAMPLE_FEED_LAYER, {
      features: many,
      sorted: many,
      sortId: "newest",
    });
    const rows = (of: DataLayerState) =>
      row.view(input(of)).details?.list?.rows.length;
    expect(rows(layer)).toBe(50);

    row.showAll = true;
    expect(rows(layer)).toBe(55);

    row.view(input({ ...layer, enabled: false }));
    expect(rows(layer)).toBe(50);
  });

  it("keeps whether the disclosure is open while the layer is on, and closes it once the layer has been off", () => {
    const row = new LayerRow();
    const layer = layerOf(SAMPLE_FEED_LAYER, {
      features: many,
      sorted: many,
      sortId: "newest",
    });
    const open = (of: DataLayerState) =>
      row.view(input(of)).details?.disclosure?.open;
    expect(open(layer)).toBe(false);

    row.expanded = true;
    expect(open(layer)).toBe(true);

    row.view(input({ ...layer, enabled: false }));
    expect(open(layer)).toBe(false);
  });

  it("keeps the outcome of a save while there are features to save, and forgets it once there are none or the layer is off", () => {
    const savable: LayerDefinition = {
      ...SAMPLE_FEED_LAYER,
      saveFeatures: true,
    };
    const features = [samplePoint("a")];
    const on = layerOf(savable, { features, sorted: features });
    const row = new LayerRow();
    row.outcome = "Saved.";

    row.view(input(on));
    expect(row.outcome).toBe("Saved.");

    row.view(input(layerOf(savable)));
    expect(row.outcome).toBeNull();

    row.outcome = "Saved.";
    row.view(input({ ...on, enabled: false }));
    expect(row.outcome).toBeNull();
  });
});
