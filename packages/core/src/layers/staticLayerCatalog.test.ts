// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { runLayerCatalogContract } from "../contracts/layerCatalog.contract";
import {
  SAMPLE_FEED_LAYER,
  SAMPLE_LAYERS,
  SAMPLE_TILE_LAYER,
} from "../fakes/layerFixtures";
import { createDecoderRegistry } from "./decoders";
import { createFormatterRegistry } from "./formatters";
import { createStaticLayerCatalog } from "./staticLayerCatalog";

const options = {
  decoders: createDecoderRegistry(),
  urlPlaceholders: ["z", "x", "y"],
  formatters: createFormatterRegistry(),
};

runLayerCatalogContract("createStaticLayerCatalog", () => ({
  catalog: createStaticLayerCatalog(SAMPLE_LAYERS, options),
  controls: { layers: SAMPLE_LAYERS, settle: () => Promise.resolve() },
}));

describe("createStaticLayerCatalog", () => {
  it("is ready on the first read, with the layers frozen and copied from the input", () => {
    const input = [SAMPLE_FEED_LAYER];
    const catalog = createStaticLayerCatalog(input, options);
    input.push(SAMPLE_TILE_LAYER);
    const state = catalog.getState();
    expect(state).toEqual({
      status: "ready",
      layers: [SAMPLE_FEED_LAYER],
      skipped: [],
      refresh: "idle",
    });
    expect(state.status === "ready" && Object.isFrozen(state.layers)).toBe(
      true,
    );
  });

  it("refuses an invalid definition when it is built, not when it is used", () => {
    expect(() =>
      createStaticLayerCatalog([{ ...SAMPLE_FEED_LAYER, group: "" }], options),
    ).toThrow(/sample-points: group/);
  });

  it("refuses a duplicate id when it is built", () => {
    expect(() =>
      createStaticLayerCatalog([SAMPLE_FEED_LAYER, SAMPLE_FEED_LAYER], options),
    ).toThrow(/sample-points: id: duplicate/);
  });

  it("never changes, so a subscriber is never called", async () => {
    const catalog = createStaticLayerCatalog(SAMPLE_LAYERS, options);
    const listener = vi.fn();
    catalog.subscribe(listener);
    await catalog.refresh();
    expect(listener).not.toHaveBeenCalled();
  });
});
