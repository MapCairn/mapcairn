// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import {
  type LayerCatalogSubject,
  runLayerCatalogContract,
} from "../contracts/layerCatalog.contract";
import type { LayerDefinition } from "../layers/definition";
import { FakeLayerCatalog } from "./FakeLayerCatalog";
import { SAMPLE_FEED_LAYER, SAMPLE_TILE_LAYER } from "./layerFixtures";

function subjectFor(
  layers?: readonly LayerDefinition[],
): () => LayerCatalogSubject {
  return () => ({
    catalog: new FakeLayerCatalog(layers),
    controls: { layers: layers ?? [], settle: () => Promise.resolve() },
  });
}

runLayerCatalogContract("FakeLayerCatalog (empty)", subjectFor());
runLayerCatalogContract(
  "FakeLayerCatalog (layers)",
  subjectFor([SAMPLE_FEED_LAYER, SAMPLE_TILE_LAYER]),
);

describe("FakeLayerCatalog", () => {
  it("is ready with no layers by default", () => {
    expect(new FakeLayerCatalog().getState()).toEqual({
      status: "ready",
      layers: [],
      skipped: [],
      refresh: "idle",
    });
  });

  it("copies the list it is given, so later changes to the input do not leak in", () => {
    const input: LayerDefinition[] = [SAMPLE_FEED_LAYER];
    const catalog = new FakeLayerCatalog(input);
    input.push(SAMPLE_TILE_LAYER);
    const state = catalog.getState();
    expect(state.status === "ready" && state.layers).toEqual([
      SAMPLE_FEED_LAYER,
    ]);
  });

  it("can be read and subscribed to through detached references, as React does", () => {
    const catalog = new FakeLayerCatalog();
    const { getState, subscribe } = catalog;
    const listener = vi.fn();
    subscribe(listener);
    catalog.setLayers([SAMPLE_FEED_LAYER]);
    expect(getState()).toBe(catalog.getState());
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("replaces the layers and tells each subscriber once", () => {
    const catalog = new FakeLayerCatalog([SAMPLE_FEED_LAYER]);
    const listener = vi.fn();
    catalog.subscribe(listener);
    catalog.setLayers([SAMPLE_TILE_LAYER]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(catalog.getState()).toEqual({
      status: "ready",
      layers: [SAMPLE_TILE_LAYER],
      skipped: [],
      refresh: "idle",
    });
  });

  it("is scripted into any state", () => {
    const catalog = new FakeLayerCatalog();
    const failed = { status: "failed", reason: "network" } as const;
    catalog.setState(failed);
    expect(catalog.getState()).toBe(failed);
    catalog.setState({ status: "loading" });
    expect(catalog.getState()).toEqual({ status: "loading" });
  });

  it("records each refresh it is asked for and changes nothing", async () => {
    const catalog = new FakeLayerCatalog([SAMPLE_FEED_LAYER]);
    const before = catalog.getState();
    await catalog.refresh();
    await catalog.refresh();
    expect(catalog.refreshes).toBe(2);
    expect(catalog.getState()).toBe(before);
  });
});
