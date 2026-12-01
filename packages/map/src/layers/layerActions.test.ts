// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  FakeFileSaver,
  FakeMessageCatalogue,
  formatMessage,
  type LayerDefinition,
  SAMPLE_FEED_LAYER,
  SAMPLE_TILE_LAYER,
  SAMPLE_TIME_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import {
  changeLayerDay,
  saveLayerFeatures,
  showingFeature,
} from "./layerActions";
import type { DataLayerState } from "./layerTypes";

const NOW = Date.UTC(2026, 10, 9, 12);
const messages = new FakeMessageCatalogue();

function layerOf(
  definition: LayerDefinition,
  controls: Record<string, string> = {},
): DataLayerState {
  const features = [samplePoint("a"), samplePoint("b")];
  return {
    definition,
    enabled: true,
    controls,
    status: { kind: "on" },
    features,
    sortId: "",
    sorted: features,
  };
}

describe("changeLayerDay", () => {
  const timed = layerOf(SAMPLE_TIME_LAYER, { time: "2026-11-08t2130" });
  const change = (controlId: string, day: string) => {
    const setControl = vi.fn();
    const moved = changeLayerDay(
      { setControl, now: () => NOW },
      timed,
      controlId,
      day,
    );
    return { setControl, moved };
  };

  it("asks for that day at the time of day shown, with nothing to say when the day has it", () => {
    const { setControl, moved } = change("time", "2026-11-01");
    expect(setControl).toHaveBeenCalledExactlyOnceWith(
      "sample-rain",
      "time",
      "2026-11-01t2130",
    );
    expect(moved).toBeNull();
  });

  it("asks for the time as it was requested and says where the control moved it", () => {
    const { setControl, moved } = change("time", "2026-11-09");
    expect(setControl).toHaveBeenCalledExactlyOnceWith(
      "sample-rain",
      "time",
      "2026-11-09t2130",
    );
    expect(formatMessage(messages, moved as NonNullable<typeof moved>)).toBe(
      "Time moved to 06:00 UTC on 9 November 2026, the nearest available.",
    );
  });

  it("builds on the first slot's day when the layer holds no value yet", () => {
    const setControl = vi.fn();
    changeLayerDay(
      { setControl, now: () => NOW },
      layerOf(SAMPLE_TIME_LAYER),
      "time",
      "2026-11-01",
    );
    expect(setControl).toHaveBeenCalledExactlyOnceWith(
      "sample-rain",
      "time",
      "2026-11-01",
    );
  });

  it.each([
    ["time", ""],
    ["time", "2026-11-10"],
    ["opacity", "2026-11-01"],
    ["missing", "2026-11-01"],
  ])("changes nothing for %s on %s", (controlId, day) => {
    const { setControl, moved } = change(controlId, day);
    expect(setControl).not.toHaveBeenCalled();
    expect(moved).toBeNull();
  });
});

describe("saveLayerFeatures", () => {
  const savable: LayerDefinition = { ...SAMPLE_FEED_LAYER, saveFeatures: true };
  const save = (definition: LayerDefinition, saver = new FakeFileSaver()) =>
    saveLayerFeatures(layerOf(definition), "csv", {
      saver,
      messages,
      now: NOW,
    }).then((outcome) => ({ outcome, saver }));

  it("hands the saver the file, named and dated by the clock's UTC day, and says how it went", async () => {
    const { outcome, saver } = await save(savable);
    expect(saver.saved.map((file) => file.filename)).toEqual([
      "sample-points-2026-11-09.csv",
    ]);
    expect(outcome?.priority).toBe("polite");
    expect(
      formatMessage(
        messages,
        outcome?.said as NonNullable<typeof outcome>["said"],
      ),
    ).toBe(
      "Saved 2 features of Sample points as sample-points-2026-11-09.csv.",
    );
  });

  it("says a failure assertively", async () => {
    const saver = new FakeFileSaver();
    saver.failWith("failed");
    const { outcome } = await save(savable, saver);
    expect(outcome?.priority).toBe("assertive");
  });

  it.each([
    ["does not allow it", SAMPLE_FEED_LAYER],
    ["is a tile layer", { ...SAMPLE_TILE_LAYER, saveFeatures: true }],
  ])("saves nothing for a layer that %s", async (_name, definition) => {
    const { outcome, saver } = await save(definition as LayerDefinition);
    expect(outcome).toBeNull();
    expect(saver.saved).toHaveLength(0);
  });
});

describe("showingFeature", () => {
  const said = (
    layer: DataLayerState | undefined,
    title: string | null = "Alpha",
  ) =>
    formatMessage(
      messages,
      showingFeature(layer, samplePoint("a", { title }), {
        formatters: createFormatterRegistry(),
        messages,
        now: NOW,
      }),
    );

  it("names the feature by its card's title", () => {
    expect(said(layerOf(SAMPLE_FEED_LAYER))).toBe("Showing Alpha on the map.");
  });

  it.each([
    ["it has no title", layerOf(SAMPLE_FEED_LAYER), null],
    ["its layer has no card", layerOf(SAMPLE_TILE_LAYER), "Alpha"],
    ["its layer is gone", undefined, "Alpha"],
  ] as const)("calls it the feature when %s", (_name, layer, title) => {
    expect(said(layer, title)).toBe("Showing the feature on the map.");
  });
});
